import type { RequestHandler } from "express";
import type { Logger } from "pino";

export function requestLogging(logger: Logger): RequestHandler {
  return (request, response, next) => {
    response.on("finish", () => {
      const durationMs = Date.now() - request.context.startedAt;
      const details = {
        requestId: request.context.requestId,
        method: request.method,
        endpoint: request.baseUrl + request.path,
        statusCode: response.statusCode,
        durationMs,
      };
      if (response.statusCode >= 500)
        logger.error(details, "request.completed");
      else if (response.statusCode >= 400)
        logger.warn(details, "request.completed");
      else logger.info(details, "request.completed");
    });
    next();
  };
}
