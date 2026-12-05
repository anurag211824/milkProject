import type { Request, Response } from "express";
import { z } from "zod";
import { env } from "../../config/env.js";

export const REFRESH_COOKIE = "mb_refresh";
const COOKIE_PATH = "/api/v1/auth";

const cookieValue = z.string().min(20).max(200);

/** httpOnly, SameSite=Strict, scoped to the auth routes; Secure outside development and tests. */
export function setRefreshCookie(res: Response, token: string, expiresAt: Date): void {
  res.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    sameSite: "strict",
    secure: env.NODE_ENV === "production",
    path: COOKIE_PATH,
    expires: expiresAt,
  });
}

export function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE, {
    httpOnly: true,
    sameSite: "strict",
    secure: env.NODE_ENV === "production",
    path: COOKIE_PATH,
  });
}

export function readRefreshCookie(req: Request): string | undefined {
  const parsed = cookieValue.safeParse(req.cookies[REFRESH_COOKIE]);
  return parsed.success ? parsed.data : undefined;
}
