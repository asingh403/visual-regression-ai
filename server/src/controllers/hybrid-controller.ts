import { readFile } from "node:fs/promises";
import type { RequestHandler } from "express";
import { ApiError } from "../middleware/error-handler.js";
import type { HybridComparisonService } from "../services/comparison/hybrid-comparison-service.js";
import type { ReportRepository } from "../services/reporting/report-repository.js";
import type { ActivityLogService } from "../services/activity/activity-log-service.js";
export function hybridController(
  service: HybridComparisonService,
  reports: ReportRepository,
  activities: ActivityLogService,
  primaryProvider: string,
): RequestHandler {
  return async (req, res, next) => {
    try {
      const files = req.files as Record<
        string,
        Express.Multer.File[] | undefined
      >;
      if (!files.baselineImage?.[0] || !files.currentImage?.[0])
        throw new ApiError(
          400,
          "INVALID_REQUEST",
          "baselineImage and currentImage are required",
        );
      const baseline = await readFile(files.baselineImage[0].path);
      const current = await readFile(files.currentImage[0].path);
      const result = await service.compare(
        baseline,
        current,
        files.baselineImage[0].mimetype,
        req.context.requestId,
      );
      reports.save(result, { baseline, current });
      activities.record({
        timestamp: result.createdAt,
        requestId: req.context.requestId,
        comparisonId: result.comparisonId,
        method: req.method,
        endpoint: req.originalUrl,
        workflow: "regression",
        subMode: "hybrid",
        baselineFileName: files.baselineImage[0].originalname,
        currentFileName: files.currentImage[0].originalname,
        primaryProvider,
        providerUsed: result.providerMetadata.visionUsedProvider,
        fallbackUsed: result.providerMetadata.visionFallbackUsed,
        status: "succeeded",
        httpStatus: 201,
        durationMs: Date.now() - req.context.startedAt,
      });
      res
        .status(201)
        .json({
          success: true,
          data: result,
          meta: {
            requestId: req.context.requestId,
            timestamp: new Date().toISOString(),
          },
        });
    } catch (error) {
      next(error);
    }
  };
}
