import type { RequestHandler } from "express";
import type { ActivityLogService } from "../services/activity/activity-log-service.js";
export function activityFailureLogging(
  activities: ActivityLogService,
  primaryProvider: string,
): RequestHandler {
  return (request, response, next) => {
    response.on("finish", () => {
      if (
        response.statusCode < 400 ||
        (!request.path.includes("/comparisons/") &&
          !request.path.includes("/reports/"))
      )
        return;
      const files = (request.files ?? {}) as Record<
        string,
        Express.Multer.File[] | undefined
      >;
      activities.record({
        timestamp: new Date().toISOString(),
        requestId: request.context.requestId,
        comparisonId:
          typeof request.params.comparisonId === "string"
            ? request.params.comparisonId
            : undefined,
        method: request.method,
        endpoint: request.originalUrl,
        workflow: request.path.includes("new-feature")
          ? "current-sprint"
          : "regression",
        subMode:
          typeof request.body?.subMode === "string"
            ? request.body.subMode
            : undefined,
        baselineFileName: files.baselineImage?.[0]?.originalname,
        currentFileName: files.currentImage?.[0]?.originalname,
        primaryProvider,
        status: "failed",
        httpStatus: response.statusCode,
        durationMs: Date.now() - request.context.startedAt,
        errorCode: response.locals.errorCode,
      });
    });
    next();
  };
}
