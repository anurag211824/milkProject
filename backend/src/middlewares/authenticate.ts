import type { NextFunction, Request, Response } from "express";
import { ApiError } from "../kernel/ApiError.js";
import { findAuthUserById } from "../modules/auth/auth.service.js";
import { verifyAccessToken } from "../modules/auth/tokens.js";

/**
 * Requires a valid Bearer access token. The employee is re-read on every request so
 * deactivation, removed login access and role changes take effect immediately.
 */
export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const header = req.get("authorization") ?? "";
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  const token = match?.[1];
  if (!token) throw ApiError.unauthorized();
  const claims = verifyAccessToken(token);
  const user = await findAuthUserById(claims.employeeId);
  if (!user) throw ApiError.unauthorized("Your account can no longer sign in. Please contact the owner.");
  req.user = user;
  next();
}
