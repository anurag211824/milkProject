import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { fetchUsers, type UsersListParams } from "./users.api";

export const usersKeys = {
  all: ["users"] as const,
  list: (params: UsersListParams) => ["users", "list", params] as const,
};

export function usersListQuery(params: UsersListParams) {
  return queryOptions({ queryKey: usersKeys.list(params), queryFn: () => fetchUsers(params) });
}

const paramsSchema = z.object({
  search: z.string().trim().max(100).optional().catch(undefined),
  access: z.enum(["enabled", "disabled"]).optional().catch(undefined),
  page: z.coerce.number().int().min(1).catch(1),
});

/** Reads list filters from the URL; bad values fall back to defaults instead of failing. */
export function usersParamsFrom(searchParams: URLSearchParams): UsersListParams {
  const parsed = paramsSchema.parse({
    search: searchParams.get("search") ?? undefined,
    access: searchParams.get("access") ?? undefined,
    page: searchParams.get("page") ?? 1,
  });
  return { search: parsed.search || undefined, access: parsed.access, page: parsed.page };
}
