import type { Request, RequestHandler } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { z } from "zod";
import { env } from "../config/env.js";
import { sendError } from "../kernel/ApiResponse.js";

// Tests sign in many times; production and development use the real limits.
const scale = env.NODE_ENV === "test" ? 100 : 1;

const emailBody = z.object({ email: z.string() }).loose();

function ipKey(req: Request): string {
  return ipKeyGenerator(req.ip ?? "unknown");
}

/** Limits per IP plus email so one person cannot lock out the whole office. */
function ipAndEmailKey(req: Request): string {
  const parsed = emailBody.safeParse(req.body);
  const email = parsed.success ? parsed.data.email.trim().toLowerCase() : "";
  return `${ipKey(req)}|${email}`;
}

function limiter(windowMinutes: number, limit: number, message: string, keyGenerator = ipKey): RequestHandler {
  return rateLimit({
    windowMs: windowMinutes * 60_000,
    limit: limit * scale,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator,
    handler: (_req, res) => sendError(res, 429, message),
  });
}

export const loginLimiter = limiter(15, 10, "Too many sign-in attempts. Please wait 15 minutes and try again.", ipAndEmailKey);
export const passwordResetLimiter = limiter(15, 5, "Too many password reset requests. Please wait 15 minutes.", ipAndEmailKey);
export const refreshLimiter = limiter(1, 30, "Too many requests. Please wait a minute.");
export const messageLimiter = limiter(1, 30, "Too many messages sent in a short time. Please wait a minute.");

/** A generous ceiling for the whole API: stops runaway scripts without getting in the way of normal work. */
export const apiLimiter = limiter(1, env.API_RATE_LIMIT_PER_MINUTE, "Too many requests from this device. Please wait a minute.");
