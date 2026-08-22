import request from 'supertest';
import { createCanvas } from 'canvas';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';
import { createLogger } from '../src/utils/logger.js';

const config = loadConfig({ NODE_ENV: 'test', ENABLE_TEXT_MODE: 'false', ENABLE_HYBRID_MODE: 'false' });
const app = createApp(config, createLogger(config));

describe('backend foundation endpoints', () => {
  it('returns health with the standard envelope and request ID', async () => {
    const response = await request(app).get('/api/v1/health').set('x-request-id', 'test-request-id');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ success: true, data: { status: 'ok' }, meta: { requestId: 'test-request-id' } });
    expect(response.headers['x-request-id']).toBe('test-request-id');
  });

  it('returns only client-safe mode configuration', async () => {
    const response = await request(app).get('/api/v1/config/modes');
    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      workflows: { currentSprint: true, regression: true },
      activityLog: { enabled: true, maxRecords: 10, retentionDays: 7 },
      visionProvider: { provider: 'gemini', model: '' },
      comparisonRequestTimeoutMs: 100_000,
    });
    expect(JSON.stringify(response.body)).not.toContain('API_KEY');
  });

  it('performs deterministic pixel comparison and serves its diff artifact', async () => {
    const baseline = createImage('#ffffff');
    const current = createImage('#000000');
    const comparison = await request(app)
      .post('/api/v1/comparisons/regression')
      .field('subMode', 'pixel')
      .attach('baselineImage', baseline, { filename: 'baseline.png', contentType: 'image/png' })
      .attach('currentImage', current, { filename: 'current.png', contentType: 'image/png' });

    expect(comparison.status).toBe(201);
    expect(comparison.body.data).toMatchObject({ workflow: 'regression', subMode: 'pixel', status: 'failed' });
    expect(comparison.body.data.pixelDiff.mismatchPercentage).toBeGreaterThan(0);
    const diff = await request(app).get(comparison.body.data.pixelDiff.diffImageUrl);
    expect(diff.status).toBe(200);
    expect(diff.headers['content-type']).toContain('image/png');
    for (const format of ['json', 'html', 'pdf']) { const report = await request(app).get(`/api/v1/reports/${comparison.body.data.comparisonId}/download`).query({ format }); expect(report.status).toBe(200); }
    const activities = await request(app).get('/api/v1/activity-logs').query({ comparisonId: comparison.body.data.comparisonId });
    expect(activities.body.data.records.length).toBe(5);
    const activitiesAfterRead = await request(app).get('/api/v1/activity-logs').query({ comparisonId: comparison.body.data.comparisonId });
    expect(activitiesAfterRead.body.data.records.length).toBe(5);
  });

  it('rejects missing images and unavailable regression modes', async () => {
    const missingImages = await request(app).post('/api/v1/comparisons/regression').field('subMode', 'pixel');
    expect(missingImages.status).toBe(400);
    expect(missingImages.body.error.code).toBe('INVALID_REQUEST');
    const failedActivities = await request(app).get('/api/v1/activity-logs').query({ status: 'failed' });
    expect(failedActivities.body.data.records.some((item: { errorCode?: string }) => item.errorCode === 'INVALID_REQUEST')).toBe(true);

    const unavailableMode = await request(app)
      .post('/api/v1/comparisons/regression')
      .field('subMode', 'text')
      .attach('baselineImage', createImage('#ffffff'), { filename: 'baseline.png', contentType: 'image/png' })
      .attach('currentImage', createImage('#ffffff'), { filename: 'current.png', contentType: 'image/png' });
    expect(unavailableMode.status).toBe(422);
    expect(unavailableMode.body.error.code).toBe('COMPARISON_VALIDATION_FAILED');
  });

  it('returns a not-found error when a diff artifact does not exist', async () => {
    const response = await request(app).get('/api/v1/reports/rg-missing/diff-image');
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('REPORT_NOT_FOUND');
  });
});

function createImage(fill: string): Buffer {
  const canvas = createCanvas(8, 8);
  const context = canvas.getContext('2d');
  context.fillStyle = fill;
  context.fillRect(0, 0, 8, 8);
  return canvas.toBuffer('image/png');
}
