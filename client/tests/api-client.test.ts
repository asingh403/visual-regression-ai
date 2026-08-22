import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { getActivityLogs, getDiffImage, getModes, runRegression } from '../src/services/api';
import { ApiClientError, requestBlob, requestJson } from '../src/services/api-client';
import { comparisonResultSchema } from '../src/types/api';

const meta = { requestId: 'req-123', timestamp: '2026-08-21T00:00:00.000Z' };
const config = {
  workflows: { currentSprint: true, regression: true },
  regressionModes: { pixel: true, text: true, hybrid: true },
  reportFormats: { html: true, pdf: true, json: true },
  maximumFileSizeBytes: 10_485_760,
  allowedImageMimeTypes: ['image/png', 'image/jpeg'],
  thresholds: { pixelPass: 98, textPass: 95, overallPass: 90 },
  themeModes: ['light', 'dark', 'system'],
  defaultTheme: 'system',
  activityLog: { enabled: true, maxRecords: 10, retentionDays: 7 },
  visionProvider: { provider: 'gemini', model: 'gemini-configured-model' },
  comparisonRequestTimeoutMs: 100_000,
};

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('API client', () => {
  it('validates and returns successful configuration data', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ success: true, data: config, meta })));
    await expect(getModes()).resolves.toEqual(config);
  });

  it('encodes activity filters and validates retained records', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({
      success: true,
      data: {
        records: [{
          timestamp: '2026-08-21T12:00:00.000Z',
          requestId: 'req-activity',
          method: 'POST',
          endpoint: '/api/v1/comparisons/regression',
          status: 'succeeded',
          httpStatus: 201,
          durationMs: 20,
        }],
      },
      meta,
    }));
    vi.stubGlobal('fetch', fetchMock);

    const response = await getActivityLogs({ comparisonId: 'rg/id', status: 'failed', provider: 'open ai', subMode: 'hybrid' });

    expect(response.records[0].requestId).toBe('req-activity');
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/activity-logs?comparisonId=rg%2Fid&status=failed&provider=open+ai&subMode=hybrid',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it('rejects malformed activity records before they reach the UI', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({
      success: true,
      data: {
        records: [{
          timestamp: 'not-a-timestamp',
          requestId: 'req-invalid',
          method: 'GET',
          endpoint: '/api/v1/activity-logs',
          status: 'succeeded',
          httpStatus: 200,
          durationMs: 'fast',
        }],
      },
      meta,
    })));

    await expect(getActivityLogs()).rejects.toMatchObject({ category: 'invalid-response' });
  });

  it('submits the regression multipart fields required by the backend contract', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({
      success: true,
      data: {
        comparisonId: 'rg-multipart',
        workflow: 'regression',
        subMode: 'pixel',
        status: 'passed',
        score: { pixelSimilarity: 100 },
        findings: [],
        thresholds: { pixelPass: 98 },
        createdAt: '2026-08-21T00:00:00.000Z',
      },
      meta,
    }));
    vi.stubGlobal('fetch', fetchMock);
    const baseline = new File(['baseline'], 'baseline.png', { type: 'image/png' });
    const current = new File(['current'], 'current.png', { type: 'image/png' });

    await runRegression(baseline, current, 'pixel', 'pdf', config.comparisonRequestTimeoutMs);

    expect(fetchMock).toHaveBeenCalledWith('/api/v1/comparisons/regression', expect.objectContaining({ method: 'POST' }));
    const body = fetchMock.mock.calls[0][1].body as FormData;
    expect(body.get('baselineImage')).toBe(baseline);
    expect(body.get('currentImage')).toBe(current);
    expect(body.get('subMode')).toBe('pixel');
    expect(body.get('reportFormat')).toBe('pdf');
  });

  it('uses the server-provided timeout budget for vision comparisons', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
    }));
    vi.stubGlobal('fetch', fetchMock);
    const baseline = new File(['baseline'], 'baseline.png', { type: 'image/png' });
    const current = new File(['current'], 'current.png', { type: 'image/png' });
    const pending = runRegression(baseline, current, 'text', 'json', 100);
    const expectation = expect(pending).rejects.toMatchObject({ category: 'timeout' });
    await vi.advanceTimersByTimeAsync(99);
    expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await expectation;
  });

  it('classifies 4xx envelopes as validation errors and retains correlation data', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({
      success: false,
      error: { code: 'INVALID_REQUEST', message: 'Invalid input', details: [] },
      meta,
    }, 422)));

    const error = await getModes().catch((reason) => reason);
    expect(error).toBeInstanceOf(ApiClientError);
    expect(error).toMatchObject({
      category: 'validation',
      status: 422,
      code: 'INVALID_REQUEST',
      requestId: 'req-123',
      message: 'Invalid input',
    });
  });

  it('classifies 5xx envelopes as backend errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({
      success: false,
      error: { code: 'SERVICE_UNAVAILABLE', message: 'Service unavailable' },
      meta,
    }, 503)));

    await expect(getModes()).rejects.toMatchObject({ category: 'backend', status: 503, code: 'SERVICE_UNAVAILABLE' });
  });

  it('classifies rejected fetches as network errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    await expect(getModes()).rejects.toMatchObject({ category: 'network', message: 'Unable to reach the service.' });
  });

  it('aborts and classifies timed-out requests', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn((_url: string, init?: RequestInit) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
    })));

    const request = requestJson('/slow', z.string(), { timeoutMs: 10 });
    const expectation = expect(request).rejects.toMatchObject({ category: 'timeout', message: 'The request timed out.' });
    await vi.advanceTimersByTimeAsync(10);
    await expectation;
  });

  it('classifies malformed JSON and schema mismatches as invalid responses', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{not-json', { status: 200 })));
    await expect(getModes()).rejects.toMatchObject({ category: 'invalid-response' });

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ success: true, data: { workflows: {} }, meta })));
    await expect(getModes()).rejects.toMatchObject({ category: 'invalid-response' });
  });

  it('requires actual provider and model metadata for vision-backed results', async () => {
    const result = {
      comparisonId: 'rg-vision',
      workflow: 'current-sprint',
      status: 'passed',
      score: { textSimilarity: 100 },
      findings: [],
      providerMetadata: {
        visionRequestedProvider: 'gemini',
        visionUsedProvider: 'openai',
        visionFallbackUsed: true,
        visionModel: undefined as string | undefined,
      },
      thresholds: {},
      createdAt: '2026-08-21T00:00:00.000Z',
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ success: true, data: result, meta })));
    await expect(requestJson('/comparison', comparisonResultSchema)).rejects.toMatchObject({ category: 'invalid-response' });

    result.providerMetadata = { ...result.providerMetadata, visionModel: 'openai-test-model' };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ success: true, data: result, meta })));
    await expect(requestJson('/comparison', comparisonResultSchema)).resolves.toMatchObject({
      providerMetadata: { visionUsedProvider: 'openai', visionModel: 'openai-test-model' },
    });
  });

  it('returns binary responses and parses an encoded server filename', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('report', {
      status: 200,
      headers: { 'content-disposition': "attachment; filename*=UTF-8''comparison%20report.pdf" },
    })));
    const response = await requestBlob('/report');
    expect(response.fileName).toBe('comparison report.pdf');
    expect(await response.blob.text()).toBe('report');
  });

  it('loads a diff image from the encoded comparison endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('diff-bytes', { status: 200, headers: { 'content-type': 'image/png' } }));
    vi.stubGlobal('fetch', fetchMock);

    const blob = await getDiffImage('rg/id');

    expect(fetchMock).toHaveBeenCalledWith('/api/v1/reports/rg%2Fid/diff-image', expect.objectContaining({ signal: expect.any(AbortSignal) }));
    expect(await blob.text()).toBe('diff-bytes');
  });
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}
