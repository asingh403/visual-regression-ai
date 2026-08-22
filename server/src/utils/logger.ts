import pino, { type Logger } from 'pino';
import type { AppConfig } from '../config/env.js';

const REDACTED_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'authorization',
  'apiKey',
  'api_key',
  'GEMINI_API_KEY',
  'OPENAI_API_KEY',
  'image',
  'imageBytes',
  'prompt',
  'rawResponse',
];

export function createLogger(config: Pick<AppConfig, 'logging' | 'nodeEnv'>): Logger {
  return pino({
    level: config.logging.level,
    base: { service: 'visual-regression-service', environment: config.nodeEnv },
    redact: { paths: REDACTED_PATHS, censor: '[REDACTED]' },
  });
}
