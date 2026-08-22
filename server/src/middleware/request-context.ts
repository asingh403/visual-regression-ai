import type { RequestHandler } from "express";
import { v4 as uuid } from "uuid";

export const requestContext: RequestHandler = (request, response, next) => {
  const suppliedRequestId = request.header("x-request-id");
  request.context = {
    requestId: suppliedRequestId || uuid(),
    startedAt: Date.now(),
  };
  response.setHeader("x-request-id", request.context.requestId);
  next();
};
