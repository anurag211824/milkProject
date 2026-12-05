import { createHmac, randomBytes } from "node:crypto";
import { ROLES, type Role } from "@milk/shared";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { env } from "../../config/env.js";
import { ApiError } from "../../kernel/ApiError.js";

const ISSUER = "milk-business-api";
const AUDIENCE = "milk-business-web";

const claimsSchema = z.object({
  sub: z.string().regex(/^\d+$/),
  role: z.enum(ROLES),
});

export interface AccessClaims {
  employeeId: number;
  role: Role;
}

export const accessTokenTtlSeconds = (): number => env.ACCESS_TOKEN_TTL_MINUTES * 60;

/** Short-lived HS256 access token; kept in memory by the frontend, never in a cookie. */
export function signAccessToken(employeeId: number, role: Role): string {
  return jwt.sign({ role }, env.JWT_ACCESS_SECRET, {
    algorithm: "HS256",
    subject: String(employeeId),
    issuer: ISSUER,
    audience: AUDIENCE,
    expiresIn: accessTokenTtlSeconds(),
  });
}

export function verifyAccessToken(token: string): AccessClaims {
  let payload: unknown;
  try {
    payload = jwt.verify(token, env.JWT_ACCESS_SECRET, { algorithms: ["HS256"], issuer: ISSUER, audience: AUDIENCE });
  } catch {
    throw ApiError.unauthorized("Your session has expired. Please sign in again.");
  }
  const claims = claimsSchema.safeParse(payload);
  if (!claims.success) throw ApiError.unauthorized("Your session is not valid. Please sign in again.");
  return { employeeId: Number(claims.data.sub), role: claims.data.role };
}

/** A random opaque token (refresh or password reset). Only its hash is stored. */
export function generateOpaqueToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Keyed SHA-256 (64 hex chars) so a leaked database cannot be used to forge tokens. */
export function hashToken(token: string): string {
  return createHmac("sha256", env.TOKEN_HASH_SECRET).update(token).digest("hex");
}
