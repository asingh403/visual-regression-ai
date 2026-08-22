import { z } from 'zod';

export const regressionModeSchema = z.enum(['pixel', 'text', 'hybrid']);
export const reportFormatSchema = z.enum(['html', 'pdf', 'json']);
export const themeModeSchema = z.enum(['light', 'dark', 'system']);
export const severitySchema = z.enum(['critical', 'high', 'medium', 'low', 'info']);
export const activityStatusSchema = z.enum(['succeeded', 'failed']);

export const healthStatusSchema = z.object({
  status: z.literal('ok'),
  version: z.string().min(1),
  environment: z.string().min(1),
});

export const modeConfigSchema = z.object({
  workflows: z.object({ currentSprint: z.boolean(), regression: z.boolean() }),
  regressionModes: z.object({ pixel: z.boolean(), text: z.boolean(), hybrid: z.boolean() }),
  reportFormats: z.object({ html: z.boolean(), pdf: z.boolean(), json: z.boolean() }),
  maximumFileSizeBytes: z.number().positive(),
  allowedImageMimeTypes: z.array(z.string().min(1)).min(1),
  thresholds: z.object({ pixelPass: z.number(), textPass: z.number(), overallPass: z.number() }),
  themeModes: z.array(themeModeSchema).min(1),
  defaultTheme: themeModeSchema,
  activityLog: z.object({
    enabled: z.boolean(),
    maxRecords: z.number().int().positive(),
    retentionDays: z.number().int().positive(),
  }),
  visionProvider: z.object({ provider: z.string().min(1), model: z.string() }),
  comparisonRequestTimeoutMs: z.number().int().positive(),
});

const findingSchema = z.object({
  id: z.string().optional(),
  category: z.string(),
  severity: severitySchema,
  source: z.string().optional(),
  description: z.string(),
  confidence: z.number().min(0).max(1).optional(),
});

const providerMetadataSchema = z.object({
  visionRequestedProvider: z.string().min(1).optional(),
  visionUsedProvider: z.string().min(1).optional(),
  visionFallbackUsed: z.boolean().optional(),
  visionModel: z.string().min(1).optional(),
  reportProvider: z.string().min(1).optional(),
  reportModel: z.string().min(1).optional(),
});

export const comparisonResultSchema = z.object({
  comparisonId: z.string().min(1),
  workflow: z.enum(['current-sprint', 'regression']),
  subMode: regressionModeSchema.optional(),
  status: z.enum(['passed', 'failed']),
  score: z.record(z.number()),
  findings: z.array(findingSchema).optional(),
  pixelDiff: z.object({
    mismatchPercentage: z.number().optional(),
    similarityPercentage: z.number().optional(),
    changedPixelCount: z.number().optional(),
    diffImageUrl: z.string().min(1),
  }).optional(),
  providerMetadata: providerMetadataSchema.optional(),
  thresholds: z.record(z.number()),
  createdAt: z.string().datetime(),
}).superRefine((result, context) => {
  const usesVision = result.workflow === 'current-sprint' || result.subMode === 'text' || result.subMode === 'hybrid';
  if (!usesVision) return;
  const metadata = result.providerMetadata;
  if (!metadata?.visionRequestedProvider || !metadata.visionUsedProvider || metadata.visionFallbackUsed === undefined || !metadata.visionModel) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['providerMetadata'],
      message: 'Vision-backed results require complete provider metadata',
    });
  }
});

export const activityRecordSchema = z.object({
  timestamp: z.string().datetime(),
  requestId: z.string().min(1),
  comparisonId: z.string().min(1).optional(),
  method: z.string().min(1),
  endpoint: z.string().min(1),
  workflow: z.string().min(1).optional(),
  subMode: z.string().min(1).optional(),
  baselineFileName: z.string().min(1).optional(),
  currentFileName: z.string().min(1).optional(),
  primaryProvider: z.string().min(1).optional(),
  providerUsed: z.string().min(1).optional(),
  fallbackUsed: z.boolean().optional(),
  status: activityStatusSchema,
  httpStatus: z.number().int().min(100).max(599),
  durationMs: z.number().nonnegative(),
  errorCode: z.string().min(1).optional(),
});

export const activityLogResponseSchema = z.object({ records: z.array(activityRecordSchema) });

export type RegressionMode = z.infer<typeof regressionModeSchema>;
export type ReportFormat = z.infer<typeof reportFormatSchema>;
export type ThemeMode = z.infer<typeof themeModeSchema>;
export type ModeConfig = z.infer<typeof modeConfigSchema>;
export type ComparisonResult = z.infer<typeof comparisonResultSchema>;
export type HealthStatus = z.infer<typeof healthStatusSchema>;
export type ActivityStatus = z.infer<typeof activityStatusSchema>;
export type ActivityRecord = z.infer<typeof activityRecordSchema>;
export type ActivityLogResponse = z.infer<typeof activityLogResponseSchema>;

export interface ActivityLogFilters {
  comparisonId?: string;
  status?: ActivityStatus;
  provider?: string;
  subMode?: RegressionMode;
}

export interface ApiEnvelope<T> {
  success: true;
  data: T;
  meta: { requestId: string; timestamp: string };
}
