import type { AuthUser, Permission } from "@milk/shared";
import { redirect } from "react-router";
import { meQuery, permissionsQuery } from "../features/auth/api/auth.queries";
import { ApiError } from "../lib/apiError";
import { refreshAccessToken } from "../lib/axios";
import { queryClient } from "../lib/queryClient";
import { getAccessToken } from "../lib/session";

export interface AppSession {
  user: AuthUser;
  permissions: readonly Permission[];
}

function loginUrl(request: Request): string {
  const url = new URL(request.url);
  const next = `${url.pathname}${url.search}`;
  return next === "/" ? "/login" : `/login?next=${encodeURIComponent(next)}`;
}

/** Only same-site relative paths are allowed as a post-login destination. */
export function safeNext(next: string | null): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

/** True when there is (or can silently be) a signed-in session. */
export async function hasSession(): Promise<boolean> {
  return getAccessToken() !== null || (await refreshAccessToken()) !== null;
}

/** Loader guard: signs in silently from the refresh cookie, or redirects to /login. */
export async function requireAuth(request: Request): Promise<AppSession> {
  if (!(await hasSession())) throw redirect(loginUrl(request));
  try {
    const [user, meta] = await Promise.all([
      queryClient.ensureQueryData(meQuery),
      queryClient.ensureQueryData(permissionsQuery),
    ]);
    return { user, permissions: meta.mine };
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) throw redirect(loginUrl(request));
    throw error;
  }
}

/** Loader guard: the user must hold at least one of the permissions, otherwise the 403 page. */
export async function requirePermission(request: Request, ...permissions: Permission[]): Promise<AppSession> {
  const session = await requireAuth(request);
  if (!permissions.some((permission) => session.permissions.includes(permission))) throw redirect("/403");
  return session;
}

export function can(session: Pick<AppSession, "permissions">, ...permissions: Permission[]): boolean {
  return permissions.some((permission) => session.permissions.includes(permission));
}
