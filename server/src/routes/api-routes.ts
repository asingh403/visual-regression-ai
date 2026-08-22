import { Router } from "express";
import type { AppConfig } from "../config/env.js";
import { configModesController } from "../controllers/config-controller.js";
import { pixelRegressionController } from "../controllers/comparison-controller.js";
import { healthController } from "../controllers/health-controller.js";
import {
  diffImageController,
  reportDownloadController,
} from "../controllers/report-controller.js";
import { visionController } from "../controllers/vision-controller.js";
import { hybridController } from "../controllers/hybrid-controller.js";
import { activityLogsController } from "../controllers/activity-controller.js";
import { createImageUpload } from "../middleware/upload.js";
import { ApiError } from "../middleware/error-handler.js";
import type { DiffArtifactRepository } from "../services/comparison/diff-artifact-repository.js";
import type { PixelComparisonService } from "../services/comparison/pixel-comparison-service.js";
import type { VisionRouter } from "../services/providers/vision-router.js";
import type { HybridComparisonService } from "../services/comparison/hybrid-comparison-service.js";
import type { ActivityLogService } from "../services/activity/activity-log-service.js";
import type { ReportRepository } from "../services/reporting/report-repository.js";
import type { ReportService } from "../services/reporting/report-service.js";

export function createApiRouter(
  config: AppConfig,
  pixelComparison: PixelComparisonService,
  diffArtifacts: DiffArtifactRepository,
  vision: VisionRouter,
  hybrid: HybridComparisonService,
  activities: ActivityLogService,
  reports: ReportRepository,
  renderer: ReportService,
): Router {
  const router = Router();
  const upload = createImageUpload(config);
  const pixelHandler = pixelRegressionController(
    pixelComparison,
    reports,
    activities,
    config.vision.primaryProvider,
  );
  const textHandler = visionController(
    vision,
    "regression-text",
    reports,
    activities,
    config.vision.primaryProvider,
  );
  const hybridHandler = hybridController(
    hybrid,
    reports,
    activities,
    config.vision.primaryProvider,
  );
  router.get("/health", healthController(config));
  router.get("/config/modes", configModesController(config));
  router.get("/activity-logs", activityLogsController(activities));
  router.post(
    "/comparisons/regression",
    upload.fields([
      { name: "baselineImage", maxCount: 1 },
      { name: "currentImage", maxCount: 1 },
    ]),
    (request, response, next) => {
      if (request.body.subMode === "text")
        return config.regressionModes.text
          ? textHandler(request, response, next)
          : next(
              new ApiError(
                422,
                "COMPARISON_VALIDATION_FAILED",
                "Text mode is disabled",
              ),
            );
      if (request.body.subMode === "hybrid")
        return config.regressionModes.hybrid
          ? hybridHandler(request, response, next)
          : next(
              new ApiError(
                422,
                "COMPARISON_VALIDATION_FAILED",
                "Hybrid mode is disabled",
              ),
            );
      return pixelHandler(request, response, next);
    },
  );
  router.post(
    "/comparisons/new-feature",
    upload.fields([{ name: "currentImage", maxCount: 1 }]),
    visionController(
      vision,
      "new-feature",
      reports,
      activities,
      config.vision.primaryProvider,
    ),
  );
  router.get(
    "/reports/:comparisonId/diff-image",
    diffImageController(diffArtifacts, reports, activities),
  );
  router.get(
    "/reports/:comparisonId/download",
    reportDownloadController(
      reports,
      renderer,
      activities,
      config,
      diffArtifacts,
    ),
  );
  return router;
}
