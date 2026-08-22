import { z } from 'zod';

export const visionFindingSchema = z.object({ category: z.string(), severity: z.enum(['critical', 'high', 'medium', 'low', 'info']), description: z.string(), confidence: z.number().min(0).max(1) });
export const visionAnalysisSchema = z.object({ extractedText: z.array(z.string()), findings: z.array(visionFindingSchema) });
export type VisionAnalysis = z.infer<typeof visionAnalysisSchema>;
export type VisionRequest = { images: Array<{ data: Buffer; mimeType: string }>; purpose: 'new-feature' | 'regression-text'; requestId: string; signal?: AbortSignal };
export interface VisionProvider { readonly name: 'gemini' | 'openai'; readonly model: string; analyze(request: VisionRequest): Promise<VisionAnalysis>; }
export type VisionFailureKind = 'timeout' | 'provider' | 'malformed_response';
export class VisionProviderError extends Error {
  constructor(message: string, readonly retryable: boolean, readonly kind: VisionFailureKind = 'provider') {
    super(message);
    this.name = 'VisionProviderError';
  }
}
