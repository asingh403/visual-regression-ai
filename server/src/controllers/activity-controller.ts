import type { RequestHandler } from "express";
import { ApiError } from "../middleware/error-handler.js";
import type { ActivityLogService } from "../services/activity/activity-log-service.js";
export const activityLogsController =
  (service: ActivityLogService): RequestHandler =>
  (req, res, next) => {
    try {
      const { comparisonId, status, provider, subMode } = req.query;
      if (status && status !== "succeeded" && status !== "failed")
        throw new ApiError(
          400,
          "INVALID_REQUEST",
          "status must be succeeded or failed",
        );
      res.json({
        success: true,
        data: {
          records: service.list({
            comparisonId:
              typeof comparisonId === "string" ? comparisonId : undefined,
            status:
              typeof status === "string"
                ? (status as "succeeded" | "failed")
                : undefined,
            providerUsed: typeof provider === "string" ? provider : undefined,
            subMode: typeof subMode === "string" ? subMode : undefined,
          }),
        },
        meta: {
          requestId: req.context.requestId,
          timestamp: new Date().toISOString(),
        },
      });
    } catch (error) {
      next(error);
    }
  };
