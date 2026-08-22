import { PassThrough } from 'node:stream';
import pino from 'pino';
import { describe, expect, it } from 'vitest';

describe('service logger', () => {
  it('redacts sensitive fields from structured log output', async () => {
    const destination = new PassThrough();
    let output = '';
    destination.on('data', (chunk) => { output += chunk.toString(); });
    const logger = pino({ redact: { paths: ['apiKey', 'authorization', 'prompt', 'imageBytes'], censor: '[REDACTED]' } }, destination);
    logger.warn({ requestId: 'req-1', apiKey: 'secret', authorization: 'Bearer token', prompt: 'full prompt', imageBytes: 'abc' }, 'provider.failed');
    await new Promise((resolve) => setImmediate(resolve));
    expect(output).toContain('req-1');
    expect(output).toContain('[REDACTED]');
    expect(output).not.toContain('secret');
    expect(output).not.toContain('Bearer token');
    expect(output).not.toContain('full prompt');
  });
});
