import 'dotenv/config';
import { z } from 'zod';

const booleanFromEnvironment = z.enum(['true', 'false']).transform((value) => value === 'true');
const commaSeparatedValues = z.string().transform((value) =>
  value.split(',').map((item) => item.trim()).filter(Boolean),
);

const environmentSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_VERSION: z.string().regex(/^v\d+$/).default('v1'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  ENABLE_CURRENT_SPRINT: booleanFromEnvironment.default('true'),
  ENABLE_REGRESSION: booleanFromEnvironment.default('true'),
  ENABLE_PIXEL_MODE: booleanFromEnvironment.default('true'),
  ENABLE_TEXT_MODE: booleanFromEnvironment.default('true'),
  ENABLE_HYBRID_MODE: booleanFromEnvironment.default('true'),
  ENABLE_HTML_REPORT: booleanFromEnvironment.default('true'),
  ENABLE_PDF_REPORT: booleanFromEnvironment.default('true'),
  ENABLE_JSON_REPORT: booleanFromEnvironment.default('true'),
  MAX_IMAGE_SIZE_MB: z.coerce.number().positive().max(100).default(10),
  ALLOWED_IMAGE_TYPES: commaSeparatedValues.default('image/png,image/jpeg'),
  TEMP_FILE_TTL_MS: z.coerce.number().int().positive().default(3_600_000),
  PIXEL_PASS_THRESHOLD: z.coerce.number().min(0).max(100).default(98),
  TEXT_PASS_THRESHOLD: z.coerce.number().min(0).max(100).default(95), OVERALL_PASS_THRESHOLD: z.coerce.number().min(0).max(100).default(90),
  SCORE_WEIGHT_CRITICAL: z.coerce.number().min(0).default(20), SCORE_WEIGHT_HIGH: z.coerce.number().min(0).default(10), SCORE_WEIGHT_MEDIUM: z.coerce.number().min(0).default(5), SCORE_WEIGHT_LOW: z.coerce.number().min(0).default(2), SCORE_WEIGHT_INFO: z.coerce.number().min(0).default(0),
  VISION_PRIMARY_PROVIDER: z.enum(['gemini', 'openai']).default('gemini'),
  VISION_PRIMARY_MODEL: z.string().default(''),
  VISION_FALLBACK_PROVIDER: z.enum(['gemini', 'openai']).default('openai'),
  VISION_FALLBACK_MODEL: z.string().default(''),
  GEMINI_API_KEY: z.string().default(''),
  OPENAI_API_KEY: z.string().default(''),
  VISION_TIMEOUT_MS: z.coerce.number().int().positive().default(30000),
  VISION_MAX_RETRIES: z.coerce.number().int().min(0).max(3).default(1),
  ENABLE_VISION_FALLBACK: booleanFromEnvironment.default('true'),
  REPORT_PROVIDER: z.enum(['gemini', 'openai']).default('gemini'), REPORT_MODEL: z.string().default(''), REQUIRE_DISTINCT_REPORT_MODEL: booleanFromEnvironment.default('true'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  ACTIVITY_LOG_ENABLED: booleanFromEnvironment.default('true'),
  ACTIVITY_LOG_MAX_RECORDS: z.coerce.number().int().positive().max(10_000).default(10),
  ACTIVITY_LOG_RETENTION_DAYS: z.coerce.number().int().positive().max(36_500).default(7),
  ENABLE_THEME_LIGHT: booleanFromEnvironment.default('true'), ENABLE_THEME_DARK: booleanFromEnvironment.default('true'), ENABLE_THEME_SYSTEM: booleanFromEnvironment.default('true'), DEFAULT_THEME: z.enum(['light', 'dark', 'system']).default('system'),
});

export type AppConfig = {
  port: number;
  nodeEnv: 'development' | 'test' | 'production';
  apiVersion: string;
  corsOrigin: string;
  workflows: { currentSprint: boolean; regression: boolean };
  regressionModes: { pixel: boolean; text: boolean; hybrid: boolean };
  reportFormats: { html: boolean; pdf: boolean; json: boolean };
  uploads: { maxImageSizeBytes: number; allowedImageTypes: string[]; tempFileTtlMs: number };
  thresholds: { pixelPass: number; textPass: number; overallPass: number }; scoring: { critical: number; high: number; medium: number; low: number; info: number };
  vision: { primaryProvider: 'gemini' | 'openai'; primaryModel: string; fallbackProvider: 'gemini' | 'openai'; fallbackModel: string; geminiApiKey: string; openaiApiKey: string; timeoutMs: number; maxRetries: number; fallbackEnabled: boolean };
  reporting: { provider: 'gemini' | 'openai'; model: string; requireDistinctModel: boolean };
  logging: { level: 'debug' | 'info' | 'warn' | 'error' };
  activityLog: { enabled: boolean; maxRecords: number; retentionDays: number };
  theme: { modes: Array<'light' | 'dark' | 'system'>; default: 'light' | 'dark' | 'system' };
};

export function loadConfig(environment: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = environmentSchema.safeParse(environment);
  if (!parsed.success) {
    throw new Error(`Invalid application configuration: ${parsed.error.issues.map((issue) => issue.message).join('; ')}`);
  }
  const value = parsed.data;
  if (!value.ENABLE_CURRENT_SPRINT && !value.ENABLE_REGRESSION) {
    throw new Error('Invalid application configuration: at least one workflow must be enabled');
  }
  if (value.ALLOWED_IMAGE_TYPES.length === 0) {
    throw new Error('Invalid application configuration: at least one image MIME type must be allowed');
  }
  if ((value.ENABLE_TEXT_MODE || value.ENABLE_HYBRID_MODE) && (!value.VISION_PRIMARY_MODEL || !value.VISION_FALLBACK_MODEL || !value.GEMINI_API_KEY || !value.OPENAI_API_KEY)) {
    throw new Error('Invalid application configuration: enabled vision modes require configured provider models and API keys');
  }
  if (value.REQUIRE_DISTINCT_REPORT_MODEL && value.REPORT_MODEL && value.REPORT_MODEL === value.VISION_PRIMARY_MODEL) throw new Error('Invalid application configuration: report and primary vision models must differ');
  const themeModes = ([['light', value.ENABLE_THEME_LIGHT], ['dark', value.ENABLE_THEME_DARK], ['system', value.ENABLE_THEME_SYSTEM]] as const).filter(([, enabled]) => enabled).map(([mode]) => mode);
  if (!themeModes.length || !themeModes.includes(value.DEFAULT_THEME)) throw new Error('Invalid application configuration: default theme must be enabled');
  return {
    port: value.PORT,
    nodeEnv: value.NODE_ENV,
    apiVersion: value.API_VERSION,
    corsOrigin: value.CORS_ORIGIN,
    workflows: { currentSprint: value.ENABLE_CURRENT_SPRINT, regression: value.ENABLE_REGRESSION },
    regressionModes: { pixel: value.ENABLE_PIXEL_MODE, text: value.ENABLE_TEXT_MODE, hybrid: value.ENABLE_HYBRID_MODE },
    reportFormats: { html: value.ENABLE_HTML_REPORT, pdf: value.ENABLE_PDF_REPORT, json: value.ENABLE_JSON_REPORT },
    uploads: {
      maxImageSizeBytes: value.MAX_IMAGE_SIZE_MB * 1024 * 1024,
      allowedImageTypes: value.ALLOWED_IMAGE_TYPES,
      tempFileTtlMs: value.TEMP_FILE_TTL_MS,
    },
    thresholds: { pixelPass: value.PIXEL_PASS_THRESHOLD, textPass: value.TEXT_PASS_THRESHOLD, overallPass: value.OVERALL_PASS_THRESHOLD }, scoring: { critical: value.SCORE_WEIGHT_CRITICAL, high: value.SCORE_WEIGHT_HIGH, medium: value.SCORE_WEIGHT_MEDIUM, low: value.SCORE_WEIGHT_LOW, info: value.SCORE_WEIGHT_INFO },
    vision: { primaryProvider: value.VISION_PRIMARY_PROVIDER, primaryModel: value.VISION_PRIMARY_MODEL, fallbackProvider: value.VISION_FALLBACK_PROVIDER, fallbackModel: value.VISION_FALLBACK_MODEL, geminiApiKey: value.GEMINI_API_KEY, openaiApiKey: value.OPENAI_API_KEY, timeoutMs: value.VISION_TIMEOUT_MS, maxRetries: value.VISION_MAX_RETRIES, fallbackEnabled: value.ENABLE_VISION_FALLBACK },
    reporting: { provider: value.REPORT_PROVIDER, model: value.REPORT_MODEL, requireDistinctModel: value.REQUIRE_DISTINCT_REPORT_MODEL },
    logging: { level: value.LOG_LEVEL },
    activityLog: {
      enabled: value.ACTIVITY_LOG_ENABLED,
      maxRecords: value.ACTIVITY_LOG_MAX_RECORDS,
      retentionDays: value.ACTIVITY_LOG_RETENTION_DAYS,
    },
    theme: { modes: themeModes, default: value.DEFAULT_THEME },
  };
}
