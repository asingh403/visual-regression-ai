import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { pinoHttp } from 'pino-http';
import type { AppConfig } from './config/env.js';
import { errorHandler } from './middleware/error-handler.js';
import { requestContext } from './middleware/request-context.js';
import { requestLogging } from './middleware/request-logging.js';
import { createApiRouter } from './routes/api-routes.js';
import { InMemoryDiffArtifactRepository } from './services/comparison/diff-artifact-repository.js';
import { PixelComparisonService } from './services/comparison/pixel-comparison-service.js';
import { GeminiVisionProvider, OpenAIVisionProvider } from './services/providers/providers.js';
import { VisionRouter } from './services/providers/vision-router.js';
import { HybridComparisonService } from './services/comparison/hybrid-comparison-service.js';
import { ScoringService } from './services/scoring/scoring-service.js';
import { ActivityLogService, InMemoryActivityLogRepository } from './services/activity/activity-log-service.js';
import { InMemoryReportRepository } from './services/reporting/report-repository.js';
import { ReportService } from './services/reporting/report-service.js';
import { activityFailureLogging } from './middleware/activity-failure-logging.js';

export function createApp(config: AppConfig, logger: Logger) {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: config.corsOrigin }));
  app.use(requestContext);
  app.use(pinoHttp({
    logger,
    autoLogging: false,
    customProps: (request) => ({
      requestId: (request as typeof request & { context?: { requestId: string } }).context?.requestId,
    }),
  }));
  app.use(requestLogging(logger));
  const diffArtifacts = new InMemoryDiffArtifactRepository();
  const pixelComparison = new PixelComparisonService(config, diffArtifacts, logger);
  const gemini = new GeminiVisionProvider(config.vision.geminiApiKey, config.vision.primaryProvider === 'gemini' ? config.vision.primaryModel : config.vision.fallbackModel);
  const openai = new OpenAIVisionProvider(config.vision.openaiApiKey, config.vision.primaryProvider === 'openai' ? config.vision.primaryModel : config.vision.fallbackModel);
  const providers = { gemini, openai };
  const vision = new VisionRouter(providers[config.vision.primaryProvider], providers[config.vision.fallbackProvider], config.vision.fallbackEnabled, logger, config.vision.timeoutMs, config.vision.maxRetries);
  const hybrid = new HybridComparisonService(pixelComparison, vision, new ScoringService(config));
  const activities = new ActivityLogService(
    config.activityLog.enabled,
    new InMemoryActivityLogRepository(config.activityLog.maxRecords, config.activityLog.retentionDays),
  );
  const reports = new InMemoryReportRepository();
  app.use(activityFailureLogging(activities, config.vision.primaryProvider));
  app.use(`/api/${config.apiVersion}`, createApiRouter(config, pixelComparison, diffArtifacts, vision, hybrid, activities, reports, new ReportService()));
  app.use(errorHandler(logger));
  return app;
}
