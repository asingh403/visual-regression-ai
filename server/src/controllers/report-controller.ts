import type { RequestHandler } from "express";
import { ApiError } from "../middleware/error-handler.js";
import type { DiffArtifactRepository } from "../services/comparison/diff-artifact-repository.js";
import type { ReportRepository } from "../services/reporting/report-repository.js";
import type { ReportService } from "../services/reporting/report-service.js";
import type { ActivityLogService } from "../services/activity/activity-log-service.js";
import type { AppConfig } from "../config/env.js";

export function diffImageController(
  artifacts: DiffArtifactRepository,
  reports: ReportRepository,
  activities: ActivityLogService,
): RequestHandler {
  return (request, response, next) => {
    try {
      const comparisonId = Array.isArray(request.params.comparisonId)
        ? request.params.comparisonId[0]
        : request.params.comparisonId;
      const artifact = artifacts.findByComparisonId(comparisonId);
      if (!artifact)
        throw new ApiError(
          404,
          "REPORT_NOT_FOUND",
          "Diff image is not available for this comparison",
        );
      const report = reports.find(comparisonId);
      activities.record({
        timestamp: new Date().toISOString(),
        requestId: request.context.requestId,
        comparisonId,
        method: request.method,
        endpoint: request.originalUrl,
        workflow: String(report?.workflow ?? "regression"),
        subMode:
          typeof report?.subMode === "string" ? report.subMode : undefined,
        status: "succeeded",
        httpStatus: 200,
        durationMs: Date.now() - request.context.startedAt,
      });
      response.type(artifact.contentType).send(artifact.data);
    } catch (error) {
      next(error);
    }
  };
}

export function reportDownloadController(
  reports: ReportRepository,
  renderer: ReportService,
  activities: ActivityLogService,
  config: AppConfig,
  diffs: DiffArtifactRepository,
): RequestHandler {
  return async (request, response, next) => {
    try {
      const comparisonId = String(request.params.comparisonId);
      const report = reports.find(comparisonId);
      if (!report)
        throw new ApiError(
          404,
          "REPORT_NOT_FOUND",
          "Report is not available for this comparison",
        );
      const format = request.query.format;
      if (format !== "json" && format !== "html" && format !== "pdf")
        throw new ApiError(
          400,
          "INVALID_REQUEST",
          "format must be html, pdf, or json",
        );
      if (!config.reportFormats[format])
        throw new ApiError(
          422,
          "REPORT_FORMAT_DISABLED",
          `${format} reports are disabled`,
        );
      const enriched = {
        ...report,
        providerMetadata: {
          ...((report.providerMetadata ?? {}) as object),
          reportProvider: config.reporting.provider,
          reportModel: config.reporting.model,
        },
      };
      const assets = { ...(reports.findAssets(comparisonId) ?? {}) };
      const diff = diffs.findByComparisonId(comparisonId)?.data;
      if (diff) assets.diff = diff;
      const data =
        format === "json"
          ? renderer.json(enriched)
          : format === "html"
            ? renderer.html(enriched, assets)
            : await renderer.pdf(enriched, assets);
      activities.record({
        timestamp: new Date().toISOString(),
        requestId: request.context.requestId,
        comparisonId,
        method: request.method,
        endpoint: request.originalUrl,
        workflow: report.workflow,
        subMode:
          typeof report.subMode === "string" ? report.subMode : undefined,
        status: "succeeded",
        httpStatus: 200,
        durationMs: Date.now() - request.context.startedAt,
      });
      response
        .type(
          format === "json"
            ? "application/json"
            : format === "html"
              ? "text/html"
              : "application/pdf",
        )
        .attachment(`${comparisonId}.${format}`)
        .send(data);
    } catch (error) {
      next(error);
    }
  };
}
