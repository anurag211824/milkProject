import { queryOptions } from "@tanstack/react-query";
import { fetchMe, fetchMyPermissions } from "./auth.api";

export const authKeys = {
  all: ["auth"] as const,
  me: ["auth", "me"] as const,
  permissions: ["auth", "permissions"] as const,
};

export const meQuery = queryOptions({ queryKey: authKeys.me, queryFn: fetchMe, staleTime: 5 * 60_000 });

export const permissionsQuery = queryOptions({
  queryKey: authKeys.permissions,
  queryFn: fetchMyPermissions,
  staleTime: 5 * 60_000,
});
