import type { LoaderFunctionArgs } from "react-router";
import { z } from "zod";
import { can, requirePermission } from "../../app/guards";
import { queryClient } from "../../lib/queryClient";
import { feedCostQuery, feedListQuery } from "./api/feed.api";

export async function feedLoader({ request }: LoaderFunctionArgs) {
  const session = await requirePermission(request, "cow-feed:read");
  const page = z.coerce.number().int().min(1).catch(1).parse(new URL(request.url).searchParams.get("page") ?? 1);
  await Promise.all([queryClient.ensureQueryData(feedCostQuery()), queryClient.ensureQueryData(feedListQuery(page))]);
  return { page, canWrite: can(session, "cow-feed:write") };
}
