import type { LoaderFunctionArgs } from "react-router";
import { can, requireAuth } from "../../app/guards";
import { queryClient } from "../../lib/queryClient";
import { collectionsChartQuery, dashboardQuery, milkChartQuery } from "./api/dashboard.api";

/** Staff with dashboard:read see today's numbers and alerts above their task tiles; everyone else sees the tiles. */
export async function homeLoader({ request }: LoaderFunctionArgs) {
  const session = await requireAuth(request);
  const dashboard = can(session, "dashboard:read");
  const money = can(session, "reports:financial");
  const loads: Promise<unknown>[] = [];
  if (dashboard) loads.push(queryClient.ensureQueryData(dashboardQuery()), queryClient.ensureQueryData(milkChartQuery()));
  if (dashboard && money) loads.push(queryClient.ensureQueryData(collectionsChartQuery()));
  await Promise.all(loads);
  return { dashboard, money, reports: can(session, "reports:financial", "reports:operational") };
}
