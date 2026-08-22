import type { RequestHandler } from "express";
import { readFile } from "node:fs/promises";
import {
  InvalidImageError,
  type PixelComparisonService,
} from "../services/comparison/pixel-comparison-service.js";
import { ApiError } from "../middleware/error-handler.js";
import type { ReportRepository } from "../services/reporting/report-repository.js";
import type { ActivityLogService } from "../services/activity/activity-log-service.js";

export function pixelRegressionController(
  pixelComparison: PixelComparisonService,
  reports: ReportRepository,
  activities: ActivityLogService,
  primaryProvider: string,
): RequestHandler {
  return async (request, response, next) => {
    try {
      const { baselineImage, currentImage } = request.files as Record<
        string,
        Express.Multer.File[] | undefined
      >;
      if (!baselineImage?.[0] || !currentImage?.[0]) {
        throw new ApiError(
          400,
          "INVALID_REQUEST",
          "baselineImage and currentImage are required",
        );
      }
      if (request.body.subMode !== "pixel") {
        throw new ApiError(
          422,
          "COMPARISON_VALIDATION_FAILED",
          "Only pixel subMode is available in the current backend phase",
        );
      }
      const baseline = await readFile(baselineImage[0].path);
      const current = await readFile(currentImage[0].path);
      const result = await pixelComparison.compare(
        baseline,
        current,
        request.context.requestId,
      );
      reports.save(result, { baseline, current });
      activities.record({
        timestamp: new Date().toISOString(),
        requestId: request.context.requestId,
        comparisonId: result.comparisonId,
        method: request.method,
        endpoint: request.originalUrl,
        workflow: "regression",
        subMode: "pixel",
        baselineFileName: baselineImage[0].originalname,
        currentFileName: currentImage[0].originalname,
        primaryProvider,
        status: "succeeded",
        httpStatus: 201,
        durationMs: Date.now() - request.context.startedAt,
      });
      response.status(201).json({
        success: true,
        data: result,
        meta: {
          requestId: request.context.requestId,
          timestamp: new Date().toISOString(),
        },
      });
    } catch (error) {
      next(
        error instanceof InvalidImageError
          ? new ApiError(422, "COMPARISON_VALIDATION_FAILED", error.message)
          : error,
      );
    }
  };
}
