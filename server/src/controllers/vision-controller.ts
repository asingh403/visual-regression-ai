import { readFile } from "node:fs/promises";
import type { RequestHandler } from "express";
import { ApiError } from "../middleware/error-handler.js";
import type { VisionRouter } from "../services/providers/vision-router.js";
import { v4 as uuid } from "uuid";
import type { ReportRepository } from "../services/reporting/report-repository.js";
import type { ActivityLogService } from "../services/activity/activity-log-service.js";
export function visionController(
  router: VisionRouter,
  kind: "new-feature" | "regression-text",
  reports: ReportRepository,
  activities: ActivityLogService,
  primaryProvider: string,
): RequestHandler {
  return async (req, res, next) => {
    try {
      const fields = req.files as Record<
        string,
        Express.Multer.File[] | undefined
      >;
      const wanted =
        kind === "new-feature"
          ? ["currentImage"]
          : ["baselineImage", "currentImage"];
      if (wanted.some((name) => !fields[name]?.[0]))
        throw new ApiError(
          400,
          "INVALID_REQUEST",
          `${wanted.join(" and ")} are required`,
        );
      const images = await Promise.all(
        wanted.map(async (name) => ({
          data: await readFile(fields[name]![0].path),
          mimeType: fields[name]![0].mimetype,
        })),
      );
      const result = await router.analyze({
        images,
        purpose: kind,
        requestId: req.context.requestId,
      });
      const comparisonId = `rg-${uuid()}`;
      const createdAt = new Date().toISOString();
      const status = result.analysis.findings.some(
        (finding) =>
          finding.severity === "critical" || finding.severity === "high",
      )
        ? "failed"
        : "passed";
      const data = {
        comparisonId,
        workflow: kind === "new-feature" ? "current-sprint" : "regression",
        subMode: kind === "regression-text" ? "text" : undefined,
        status,
        score: {
          textSimilarity: Math.max(
            0,
            100 - result.analysis.findings.length * 10,
          ),
        },
        findings: result.analysis.findings,
        extractedText: result.analysis.extractedText,
        providerMetadata: {
          visionRequestedProvider: primaryProvider,
          visionUsedProvider: result.providerUsed,
          visionFallbackUsed: result.fallbackUsed,
          visionModel: result.modelUsed,
        },
        thresholds: {},
        createdAt,
      };
      reports.save(
        data,
        kind === "regression-text"
          ? { baseline: images[0]?.data, current: images[1]?.data }
          : { current: images[0]?.data },
      );
      activities.record({
        timestamp: createdAt,
        requestId: req.context.requestId,
        comparisonId,
        method: req.method,
        endpoint: req.originalUrl,
        workflow: data.workflow,
        subMode: data.subMode,
        baselineFileName: fields.baselineImage?.[0]?.originalname,
        currentFileName: fields.currentImage?.[0]?.originalname,
        primaryProvider,
        providerUsed: result.providerUsed,
        fallbackUsed: result.fallbackUsed,
        status: "succeeded",
        httpStatus: 201,
        durationMs: Date.now() - req.context.startedAt,
      });
      res
        .status(201)
        .json({
          success: true,
          data,
          meta: {
            requestId: req.context.requestId,
            timestamp: new Date().toISOString(),
          },
        });
    } catch (error) {
      next(
        error instanceof ApiError
          ? error
          : new ApiError(
              502,
              "VISION_PROVIDER_ERROR",
              "Vision analysis could not be completed",
            ),
      );
    }
  };
}
