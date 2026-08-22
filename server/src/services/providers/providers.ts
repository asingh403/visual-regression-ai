import { GoogleGenAI } from '@google/genai';
import OpenAI from 'openai';
import { z } from 'zod';
import { visionAnalysisSchema, type VisionAnalysis, type VisionProvider, type VisionRequest, VisionProviderError } from './vision-provider.js';

const prompt = 'Return JSON only: {"extractedText":[string],"findings":[{"category":string,"severity":"critical|high|medium|low|info","description":string,"confidence":number}]}. Analyze visible UI text and layout. New-feature findings must be heuristic/suspected.';
const parse = (content: string): VisionAnalysis => visionAnalysisSchema.parse(JSON.parse(content));
const retryable = (error: any) => {
  const networkCode = error?.code ?? error?.cause?.code;
  return [408, 429, 500, 502, 503, 504].includes(error?.status)
    || ['AbortError', 'TimeoutError', 'APIConnectionError', 'APIConnectionTimeoutError'].includes(error?.name)
    || ['ECONNRESET', 'ECONNREFUSED', 'ETIMEDOUT', 'ENOTFOUND', 'EAI_AGAIN'].includes(networkCode)
    || error instanceof TypeError;
};
const providerError = (provider: string, error: unknown) => {
  if (error instanceof SyntaxError || error instanceof z.ZodError) return new VisionProviderError(`${provider} returned malformed vision data`, true, 'malformed_response');
  if (['AbortError', 'TimeoutError', 'APIConnectionTimeoutError'].includes((error as { name?: string })?.name ?? '')) return new VisionProviderError(`${provider} vision request timed out`, true, 'timeout');
  return new VisionProviderError(`${provider} vision request failed`, retryable(error));
};

export class GeminiVisionProvider implements VisionProvider {
  readonly name = 'gemini' as const;
  constructor(private readonly apiKey: string, readonly model: string) {}
  async analyze(request: VisionRequest): Promise<VisionAnalysis> { try {
    const client: any = new GoogleGenAI({ apiKey: this.apiKey });
    const response = await client.models.generateContent({ model: this.model, contents: [{ role: 'user', parts: [{ text: prompt }, ...request.images.map((image) => ({ inlineData: { mimeType: image.mimeType, data: image.data.toString('base64') } }))] }], config: { responseMimeType: 'application/json', abortSignal: request.signal } });
    return parse(response.text);
  } catch (error) { throw providerError('Gemini', error); } }
}
export class OpenAIVisionProvider implements VisionProvider {
  readonly name = 'openai' as const;
  constructor(private readonly apiKey: string, readonly model: string) {}
  async analyze(request: VisionRequest): Promise<VisionAnalysis> { try {
    const client = new OpenAI({ apiKey: this.apiKey, maxRetries: 0 });
    const response: any = await client.responses.create({ model: this.model, input: [{ role: 'user', content: [{ type: 'input_text', text: prompt }, ...request.images.map((image) => ({ type: 'input_image', image_url: `data:${image.mimeType};base64,${image.data.toString('base64')}` }))] }] } as any, { signal: request.signal });
    return parse(response.output_text);
  } catch (error) { throw providerError('OpenAI', error); } }
}
