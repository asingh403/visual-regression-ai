import { PassThrough } from 'node:stream';
import pino from 'pino';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VisionProviderError, type VisionProvider } from '../src/services/providers/vision-provider.js';
import { VisionRouter } from '../src/services/providers/vision-router.js';

const request = { images: [], purpose: 'new-feature' as const, requestId: 'req-1' };
const analysis = { extractedText: [], findings: [] };

afterEach(() => vi.useRealTimers());

describe('vision provider routing', () => {
  it('returns the primary provider and model when the primary succeeds', async () => {
    const primary = provider('gemini', 'gemini-test-model', async () => analysis);
    const fallback = provider('openai', 'openai-test-model', async () => analysis);
    const result = await router(primary, fallback).analyze(request);
    expect(result).toMatchObject({ providerUsed: 'gemini', modelUsed: 'gemini-test-model', fallbackUsed: false });
  });

  it('retries the primary once and returns without fallback when the retry succeeds', async () => {
    let primaryAttempts = 0;
    let fallbackAttempts = 0;
    const primary = provider('gemini', 'gemini-test-model', async () => {
      primaryAttempts += 1;
      if (primaryAttempts === 1) throw new VisionProviderError('temporary outage', true);
      return analysis;
    });
    const fallback = provider('openai', 'openai-test-model', async () => { fallbackAttempts += 1; return analysis; });
    const result = await router(primary, fallback, 30_000, 1).analyze(request);
    expect(primaryAttempts).toBe(2);
    expect(fallbackAttempts).toBe(0);
    expect(result).toMatchObject({ providerUsed: 'gemini', fallbackUsed: false });
  });

  it('uses fallback once after retryable primary attempts are exhausted', async () => {
    let primaryAttempts = 0;
    let fallbackAttempts = 0;
    const primary = provider('gemini', 'gemini-test-model', async () => { primaryAttempts += 1; throw new VisionProviderError('rate limited', true); });
    const fallback = provider('openai', 'openai-test-model', async () => { fallbackAttempts += 1; return analysis; });
    const result = await router(primary, fallback, 30_000, 1).analyze(request);
    expect(primaryAttempts).toBe(2);
    expect(fallbackAttempts).toBe(1);
    expect(result).toMatchObject({ providerUsed: 'openai', modelUsed: 'openai-test-model', fallbackUsed: true });
  });

  it('does not retry or fallback for non-retryable failures', async () => {
    let primaryAttempts = 0;
    let fallbackAttempts = 0;
    const primary = provider('gemini', 'gemini-test-model', async () => { primaryAttempts += 1; throw new VisionProviderError('unauthorized', false); });
    const fallback = provider('openai', 'openai-test-model', async () => { fallbackAttempts += 1; return analysis; });
    await expect(router(primary, fallback, 30_000, 1).analyze(request)).rejects.toThrow('unauthorized');
    expect(primaryAttempts).toBe(1);
    expect(fallbackAttempts).toBe(0);
  });

  it('times out, aborts each primary attempt, then uses fallback', async () => {
    vi.useFakeTimers();
    const aborted: boolean[] = [];
    const primary = provider('gemini', 'gemini-test-model', (providerRequest) => new Promise((_resolve) => {
      providerRequest.signal?.addEventListener('abort', () => aborted.push(true), { once: true });
    }));
    const fallback = provider('openai', 'openai-test-model', async () => analysis);
    const pending = router(primary, fallback, 20, 1).analyze(request);
    await vi.advanceTimersByTimeAsync(40);
    const result = await pending;
    expect(aborted).toHaveLength(2);
    expect(result).toMatchObject({ providerUsed: 'openai', fallbackUsed: true });
  });

  it('logs correlated timeout, fallback, and completion events without request content', async () => {
    vi.useFakeTimers();
    const destination = new PassThrough();
    let output = '';
    destination.on('data', (chunk) => { output += chunk.toString(); });
    const logger = pino(destination);
    const primary = provider('gemini', 'gemini-test-model', async () => new Promise(() => {}));
    const fallback = provider('openai', 'openai-test-model', async () => analysis);
    const pending = new VisionRouter(primary, fallback, true, logger, 10, 0).analyze(request);
    await vi.advanceTimersByTimeAsync(10);
    await pending;
    expect(output).toContain('req-1');
    expect(output).toContain('vision.provider.timeout');
    expect(output).toContain('vision.provider.fallback');
    expect(output).toContain('vision.provider.completed');
    expect(output).not.toContain('imageBytes');
  });

  it('returns a sanitized timeout error when the final fallback attempt times out', async () => {
    vi.useFakeTimers();
    const primary = provider('gemini', 'gemini-test-model', async () => { throw new VisionProviderError('temporary outage', true); });
    const fallback = provider('openai', 'openai-test-model', async () => new Promise(() => {}));
    const pending = router(primary, fallback, 10, 0).analyze(request);
    const expectation = expect(pending).rejects.toMatchObject({
      name: 'VisionProviderError',
      message: 'Vision provider request timed out',
      kind: 'timeout',
      retryable: true,
    });
    await vi.advanceTimersByTimeAsync(10);
    await expectation;
  });
});

function provider(name: VisionProvider['name'], model: string, analyze: VisionProvider['analyze']): VisionProvider {
  return { name, model, analyze };
}

function router(primary: VisionProvider, fallback: VisionProvider, timeoutMs = 30_000, maxRetries = 0) {
  return new VisionRouter(primary, fallback, true, pino({ enabled: false }), timeoutMs, maxRetries);
}
