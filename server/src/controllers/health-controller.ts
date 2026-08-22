import type { RequestHandler } from "express";
import type { AppConfig } from "../config/env.js";

export function healthController(config: AppConfig): RequestHandler {
  return (request, response) =>
    response.json({
      success: true,
      data: {
        status: "ok",
        version: process.env.npm_package_version ?? "0.1.0",
        environment: config.nodeEnv,
      },
      meta: {
        requestId: request.context.requestId,
        timestamp: new Date().toISOString(),
      },
    });
}
