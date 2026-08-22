import type { RequestHandler } from "express";
import type { AppConfig } from "../config/env.js";

export function configModesController(config: AppConfig): RequestHandler {
  return (request, response) =>
    response.json({
      success: true,
      data: {
        workflows: config.workflows,
        regressionModes: config.regressionModes,
        reportFormats: config.reportFormats,
        maximumFileSizeBytes: config.uploads.maxImageSizeBytes,
        allowedImageMimeTypes: config.uploads.allowedImageTypes,
        thresholds: config.thresholds,
        themeModes: config.theme.modes,
        defaultTheme: config.theme.default,
        activityLog: config.activityLog,
        visionProvider: {
          provider: config.vision.primaryProvider,
          model: config.vision.primaryModel,
        },
        comparisonRequestTimeoutMs:
          config.vision.timeoutMs *
            (config.vision.maxRetries +
              1 +
              (config.vision.fallbackEnabled ? 1 : 0)) +
          10_000,
      },
      meta: {
        requestId: request.context.requestId,
        timestamp: new Date().toISOString(),
      },
    });
}
