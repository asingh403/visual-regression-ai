import type { Logger } from 'pino';
import type { VisionAnalysis, VisionProvider, VisionRequest } from './vision-provider.js';
import { VisionProviderError } from './vision-provider.js';
export class VisionRouter {
  constructor(
    private readonly primary: VisionProvider,
    private readonly fallback: VisionProvider,
    private readonly fallbackEnabled: boolean,
    private readonly logger: Logger,
    private readonly timeoutMs = 30_000,
    private readonly maxRetries = 0,
  ) {}
  get requestedProvider() { return this.primary.name; }
  async analyze(request: VisionRequest): Promise<{ analysis: VisionAnalysis; providerUsed: string; modelUsed: string; fallbackUsed: boolean }> {
    try {
      const analysis = await this.execute(request, this.primary, this.maxRetries + 1, false);
      return { analysis, providerUsed: this.primary.name, modelUsed: this.primary.model, fallbackUsed: false };
    } catch (error) {
      const providerError = asProviderError(error);
      if (!providerError.retryable || !this.fallbackEnabled) {
        this.logger.error({ requestId: request.requestId, provider: this.primary.name, model: this.primary.model, failureKind: providerError.kind, retryable: providerError.retryable }, 'vision.routing.exhausted');
        throw providerError;
      }
      this.logger.warn({ requestId: request.requestId, provider: this.primary.name, fallbackProvider: this.fallback.name }, 'vision.provider.fallback');
      try {
        const analysis = await this.execute(request, this.fallback, 1, true);
        return { analysis, providerUsed: this.fallback.name, modelUsed: this.fallback.model, fallbackUsed: true };
      } catch (fallbackError) {
        const finalError = asProviderError(fallbackError);
        this.logger.error({ requestId: request.requestId, provider: this.fallback.name, model: this.fallback.model, failureKind: finalError.kind, retryable: finalError.retryable, fallbackUsed: true }, 'vision.routing.exhausted');
        throw finalError;
      }
    }
  }

  private async execute(request: VisionRequest, provider: VisionProvider, maximumAttempts: number, fallbackUsed: boolean): Promise<VisionAnalysis> {
    for (let attempt = 1; attempt <= maximumAttempts; attempt += 1) {
      const startedAt = Date.now();
      const controller = new AbortController();
      let timeout: ReturnType<typeof setTimeout> | undefined;
      this.logger.info({ requestId: request.requestId, provider: provider.name, model: provider.model, attempt, maximumAttempts, timeoutMs: this.timeoutMs, fallbackUsed }, 'vision.provider.attempt');
      try {
        const timedOut = new Promise<never>((_resolve, reject) => {
          timeout = setTimeout(() => {
            controller.abort();
            reject(new VisionProviderError('Vision provider request timed out', true, 'timeout'));
          }, this.timeoutMs);
        });
        const analysis = await Promise.race([provider.analyze({ ...request, signal: controller.signal }), timedOut]);
        this.logger.info({ requestId: request.requestId, provider: provider.name, model: provider.model, attempt, durationMs: Date.now() - startedAt, fallbackUsed }, 'vision.provider.completed');
        return analysis;
      } catch (error) {
        const providerError = asProviderError(error);
        const details = { requestId: request.requestId, provider: provider.name, model: provider.model, attempt, maximumAttempts, durationMs: Date.now() - startedAt, failureKind: providerError.kind, retryable: providerError.retryable, fallbackUsed };
        if (providerError.kind === 'timeout') this.logger.warn(details, 'vision.provider.timeout');
        else this.logger.warn(details, 'vision.provider.failed');
        if (!providerError.retryable || attempt === maximumAttempts) throw providerError;
        this.logger.warn({ ...details, nextAttempt: attempt + 1 }, 'vision.provider.retry');
      } finally {
        if (timeout) clearTimeout(timeout);
      }
    }
    throw new VisionProviderError('Vision provider attempts exhausted', true);
  }
}

function asProviderError(error: unknown): VisionProviderError {
  return error instanceof VisionProviderError
    ? error
    : new VisionProviderError('Vision provider request failed', false);
}
