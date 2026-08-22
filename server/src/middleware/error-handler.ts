import type { ErrorRequestHandler } from "express";
import type { Logger } from "pino";
import multer from "multer";

export class ApiError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details: unknown[] = [],
  ) {
    super(message);
  }
}

export function errorHandler(logger: Logger): ErrorRequestHandler {
  return (error: unknown, request, response, _next) => {
    const apiError =
      error instanceof ApiError
        ? error
        : error instanceof multer.MulterError &&
            error.code === "LIMIT_FILE_SIZE"
          ? new ApiError(
              413,
              "FILE_TOO_LARGE",
              "Uploaded image exceeds the configured size limit",
            )
          : new ApiError(
              500,
              "INTERNAL_SERVER_ERROR",
              "An unexpected error occurred",
            );
    logger[apiError.statusCode >= 500 ? "error" : "warn"](
      {
        requestId: request.context?.requestId,
        errorCode: apiError.code,
        err: error,
      },
      "request.failed",
    );
    response.locals.errorCode = apiError.code;
    response.status(apiError.statusCode).json({
      success: false,
      error: {
        code: apiError.code,
        message: apiError.message,
        details: apiError.details,
      },
      meta: {
        requestId: request.context?.requestId,
        timestamp: new Date().toISOString(),
      },
    });
  };
}
