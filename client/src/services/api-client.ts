import { z } from 'zod';

export type ApiErrorCategory = 'validation' | 'backend' | 'network' | 'timeout' | 'invalid-response';

export class ApiClientError extends Error {
  constructor(
    message: string,
    readonly category: ApiErrorCategory,
    readonly status?: number,
    readonly code?: string,
    readonly requestId?: string,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

const responseMetaSchema = z.object({
  requestId: z.string(),
  timestamp: z.string(),
});

const errorEnvelopeSchema = z.object({
  success: z.literal(false),
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
  meta: responseMetaSchema,
});

const successEnvelopeSchema = z.object({
  success: z.literal(true),
  data: z.unknown(),
  meta: responseMetaSchema,
});

export interface RequestOptions extends RequestInit {
  timeoutMs?: number;
}

export interface BinaryResponse {
  blob: Blob;
  fileName?: string;
}

const DEFAULT_TIMEOUT_MS = 30_000;

export async function requestJson<T>(url: string, schema: z.ZodType<T>, options: RequestOptions = {}): Promise<T> {
  const response = await performRequest(url, options);
  const body = await parseJson(response, response.ok);

  if (!response.ok) throw httpError(response.status, body);

  const envelope = successEnvelopeSchema.safeParse(body);
  if (!envelope.success) throw invalidResponseError();
  const data = schema.safeParse(envelope.data.data);
  if (!data.success) throw invalidResponseError();
  return data.data;
}

export async function requestBlob(url: string, options: RequestOptions = {}): Promise<BinaryResponse> {
  const response = await performRequest(url, options);
  if (!response.ok) {
    const body = await parseJson(response, false);
    throw httpError(response.status, body);
  }
  try {
    return {
      blob: await response.blob(),
      fileName: fileNameFromContentDisposition(response.headers.get('content-disposition')),
    };
  } catch {
    throw invalidResponseError();
  }
}

async function performRequest(url: string, options: RequestOptions): Promise<Response> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, signal: externalSignal, ...requestInit } = options;
  const controller = new AbortController();
  const abortFromExternalSignal = () => controller.abort();
  if (externalSignal?.aborted) controller.abort();
  else externalSignal?.addEventListener('abort', abortFromExternalSignal, { once: true });
  const timeout = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, { ...requestInit, signal: controller.signal });
  } catch {
    if (controller.signal.aborted) {
      throw new ApiClientError('The request timed out.', 'timeout');
    }
    throw new ApiClientError('Unable to reach the service.', 'network');
  } finally {
    globalThis.clearTimeout(timeout);
    externalSignal?.removeEventListener('abort', abortFromExternalSignal);
  }
}

async function parseJson(response: Response, successResponse: boolean): Promise<unknown> {
  try {
    return JSON.parse(await response.text());
  } catch {
    if (successResponse) throw invalidResponseError();
    return undefined;
  }
}

function httpError(status: number, body: unknown): ApiClientError {
  const parsed = errorEnvelopeSchema.safeParse(body);
  const category: ApiErrorCategory = status >= 400 && status < 500 ? 'validation' : 'backend';
  if (parsed.success) {
    return new ApiClientError(
      parsed.data.error.message,
      category,
      status,
      parsed.data.error.code,
      parsed.data.meta.requestId,
    );
  }
  return new ApiClientError(`Request failed with status ${status}.`, category, status);
}

function invalidResponseError(): ApiClientError {
  return new ApiClientError('The server returned an invalid response.', 'invalid-response');
}

function fileNameFromContentDisposition(value: string | null): string | undefined {
  if (!value) return undefined;
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(value)?.[1];
  if (encoded) {
    try { return decodeURIComponent(encoded); } catch { return encoded; }
  }
  return /filename="?([^";]+)"?/i.exec(value)?.[1];
}
