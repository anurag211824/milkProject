import { changePasswordSchema, forgotPasswordSchema, loginSchema, resetPasswordSchema } from "@milk/shared";
import type { Request } from "express";
import { definePublicRoute, defineRoute, type RouteDefinition } from "../../kernel/defineRoute.js";
import { ok } from "../../kernel/ApiResponse.js";
import { loginLimiter, passwordResetLimiter, refreshLimiter } from "../../middlewares/rateLimit.js";
import * as auth from "./auth.service.js";
import { clearRefreshCookie, readRefreshCookie, setRefreshCookie } from "./cookies.js";

function sessionMeta(req: Request): auth.SessionMeta {
  const agent = req.get("user-agent");
  return { userAgent: agent ? agent.slice(0, 500) : null };
}

/** The JSON part of a session; the refresh token only ever travels in the httpOnly cookie. */
function sessionBody(session: auth.Session) {
  return { accessToken: session.accessToken, expiresInSeconds: session.expiresInSeconds, user: session.user };
}

export const authRoutes: RouteDefinition[] = [
  definePublicRoute("post", "/auth/login")
    .describe("Authenticate an employee and create a session")
    .use(loginLimiter)
    .body(loginSchema)
    .handle(async ({ body, req, res }) => {
      const session = await auth.login(body, sessionMeta(req));
      setRefreshCookie(res, session.refreshToken, session.refreshExpiresAt);
      return ok("Signed in", sessionBody(session));
    }),

  definePublicRoute("post", "/auth/logout")
    .describe("Log out and revoke the current refresh token")
    .handle(async ({ req, res }) => {
      await auth.logout(readRefreshCookie(req));
      clearRefreshCookie(res);
      return ok("Signed out", null);
    }),

  definePublicRoute("post", "/auth/refresh")
    .describe("Exchange the refresh cookie for a new access token (rotates the cookie)")
    .use(refreshLimiter)
    .handle(async ({ req, res }) => {
      try {
        const session = await auth.refreshSession(readRefreshCookie(req), sessionMeta(req));
        setRefreshCookie(res, session.refreshToken, session.refreshExpiresAt);
        return ok("Session refreshed", sessionBody(session));
      } catch (error) {
        clearRefreshCookie(res);
        throw error;
      }
    }),

  defineRoute("get", "/auth/me", "authenticated")
    .describe("Return the signed-in employee, role and permissions")
    .handle(({ user }) => ok("Current user", user)),

  defineRoute("patch", "/auth/change-password", "authenticated")
    .describe("Change the signed-in employee's password")
    .body(changePasswordSchema)
    .handle(async ({ user, body, req }) => {
      await auth.changePassword(user, body, readRefreshCookie(req), { actorId: user.id, requestId: req.requestId });
      return ok("Password changed. Other devices were signed out.", null);
    }),

  definePublicRoute("post", "/auth/forgot-password")
    .describe("Start a password reset (link valid for 30 minutes)")
    .use(passwordResetLimiter)
    .body(forgotPasswordSchema)
    .handle(async ({ body }) => {
      await auth.forgotPassword(body.email);
      return ok("If this email belongs to an account, a reset link has been sent.", null);
    }),

  definePublicRoute("post", "/auth/reset-password")
    .describe("Set a new password with a valid reset token")
    .use(passwordResetLimiter)
    .body(resetPasswordSchema)
    .handle(async ({ body, req }) => {
      await auth.resetPassword(body, req.requestId);
      return ok("Password changed. You can sign in now.", null);
    }),
];
