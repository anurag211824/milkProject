import {
  authUserSchema, loginResultSchema, metaPermissionsSchema,
  type AuthUser, type ChangePasswordInput, type ForgotPasswordInput, type LoginInput, type LoginResult,
  type MetaPermissions, type ResetPasswordInput,
} from "@milk/shared";
import { z } from "zod";
import { apiGet, apiSend, http } from "../../../lib/axios";

export function login(input: LoginInput): Promise<LoginResult> {
  return apiSend("post", "/auth/login", input, loginResultSchema, { skipAuthRefresh: true });
}

/** Revokes the refresh cookie. Signing out locally must work even if the server is unreachable. */
export async function logout(): Promise<void> {
  await http.post("/auth/logout", undefined, { skipAuthRefresh: true }).catch(() => undefined);
}

export function fetchMe(): Promise<AuthUser> {
  return apiGet("/auth/me", authUserSchema);
}

export function fetchMyPermissions(): Promise<MetaPermissions> {
  return apiGet("/meta/permissions", metaPermissionsSchema);
}

export async function changePassword(input: ChangePasswordInput): Promise<void> {
  await apiSend("patch", "/auth/change-password", input, z.null());
}

export async function forgotPassword(input: ForgotPasswordInput): Promise<void> {
  await apiSend("post", "/auth/forgot-password", input, z.null(), { skipAuthRefresh: true });
}

export async function resetPassword(input: ResetPasswordInput): Promise<void> {
  await apiSend("post", "/auth/reset-password", input, z.null(), { skipAuthRefresh: true });
}
