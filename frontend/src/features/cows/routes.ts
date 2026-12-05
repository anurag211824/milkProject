import { idSchema } from "@milk/shared";
import { data, type LoaderFunctionArgs } from "react-router";
import { z } from "zod";
import { can, requirePermission } from "../../app/guards";
import { queryClient } from "../../lib/queryClient";
import { cowFeedQuery, cowHealthQuery, cowMilkQuery, cowQuery, cowsQuery, cowSummaryQuery, cowTabFrom, productionQuery, type CowGroup } from "./api/cows.api";

export function cowListParams(searchParams: URLSearchParams): { group: CowGroup; search: string; page: number } {
  return z
    .object({
      group: z.enum(["herd", "sold", "dead", "all"]).catch("herd"),
      search: z.string().max(100).catch(""),
      page: z.coerce.number().int().min(1).catch(1),
    })
    .parse({ group: searchParams.get("group") ?? "herd", search: searchParams.get("search") ?? "", page: searchParams.get("page") ?? 1 });
}

export async function cowsLoader({ request }: LoaderFunctionArgs) {
  const session = await requirePermission(request, "cows:read");
  const params = cowListParams(new URL(request.url).searchParams);
  await Promise.all([queryClient.ensureQueryData(cowsQuery(params.group, params.search, params.page)), queryClient.ensureQueryData(cowSummaryQuery())]);
  return { canWrite: can(session, "cows:write") };
}

export async function cowLoader({ request, params }: LoaderFunctionArgs) {
  const session = await requirePermission(request, "cows:read");
  const id = idSchema.safeParse(params.id);
  if (!id.success) throw data("Not found", { status: 404 });
  const { tab, page } = cowTabFrom(new URL(request.url).searchParams);
  const access = {
    canWrite: can(session, "cows:write"),
    canMilk: can(session, "milk-records:read", "milk-records:own"),
    canHealth: can(session, "cow-health:read"),
    canFeed: can(session, "cow-feed:read"),
  };
  const loads: Promise<unknown>[] = [queryClient.ensureQueryData(cowQuery(id.data)), queryClient.ensureQueryData(productionQuery(id.data))];
  if (tab === "milk" && access.canMilk) loads.push(queryClient.ensureQueryData(cowMilkQuery(id.data, page)));
  if (tab === "health" && access.canHealth) loads.push(queryClient.ensureQueryData(cowHealthQuery(id.data, page)));
  if (tab === "feed" && access.canFeed) loads.push(queryClient.ensureQueryData(cowFeedQuery(id.data, page)));
  await Promise.all(loads);
  return { id: id.data, tab, page, ...access };
}
