import type { ErrorRequestHandler, RequestHandler } from "express";
import { z } from "zod";
import { logger } from "../config/logger.js";
import { mapPgError } from "../db/pgErrors.js";
import { ApiError } from "../kernel/ApiError.js";
import { sendError } from "../kernel/ApiResponse.js";

// Errors raised by express.json() carry a "type" such as entity.parse.failed.
const bodyParserError = z.object({ type: z.string(), status: z.number() }).loose();

export const notFoundHandler: RequestHandler = (_req, res) => {
  sendError(res, 404, "Route not found");
};

/** Turns every error into the standard envelope. Never leaks SQL, stack traces or tokens. */
export const errorHandler: ErrorRequestHandler = (error: unknown, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  if (error instanceof ApiError) {
    sendError(res, error.status, error.message, error.errors);
    return;
  }
  const parserError = bodyParserError.safeParse(error);
  if (parserError.success) {
    const { type, status } = parserError.data;
    if (type === "entity.parse.failed") return sendError(res, 400, "The request body is not valid JSON");
    if (type === "entity.too.large") return sendError(res, 413, "The request is too large");
    if (status >= 400 && status < 500) return sendError(res, 400, "The request could not be read");
  }
  const mapped = mapPgError(error);
  if (mapped) {
    logger.warn({ err: error, requestId: req.requestId }, "Database rule rejected a request");
    sendError(res, mapped.status, mapped.message);
    return;
  }
  logger.error({ err: error, requestId: req.requestId }, "Unhandled error");
  sendError(res, 500, "Something went wrong on our side. Please try again.");
};
