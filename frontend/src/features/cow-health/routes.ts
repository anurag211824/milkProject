import type { LoaderFunctionArgs } from "react-router";
import { z } from "zod";
import { can, requirePermission } from "../../app/guards";
import { queryClient } from "../../lib/queryClient";
import { checkupsDueQuery, healthListQuery, sickCowsQuery } from "./api/health.api";

export type HealthTab = "sick" | "due" | "all";

export async function healthLoader({ request }: LoaderFunctionArgs) {
  const session = await requirePermission(request, "cow-health:read");
  const url = new URL(request.url);
  const { tab, page } = z
    .object({ tab: z.enum(["sick", "due", "all"]).catch("sick"), page: z.coerce.number().int().min(1).catch(1) })
    .parse({ tab: url.searchParams.get("tab") ?? "sick", page: url.searchParams.get("page") ?? 1 });
  await Promise.all([
    queryClient.ensureQueryData(sickCowsQuery()),
    queryClient.ensureQueryData(checkupsDueQuery()),
    tab === "all" ? queryClient.ensureQueryData(healthListQuery(page)) : Promise.resolve(null),
  ]);
  return { tab, page, canWrite: can(session, "cow-health:write") };
}
