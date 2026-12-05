import type { LoaderFunctionArgs } from "react-router";
import { z } from "zod";
import { can, requirePermission } from "../../app/guards";
import { todayIso } from "../../lib/format";
import { queryClient } from "../../lib/queryClient";
import { reconciliationQuery, stockDayQuery } from "./api/stock.api";

export async function stockLoader({ request }: LoaderFunctionArgs) {
  const session = await requirePermission(request, "daily-stock:read");
  const today = todayIso();
  const date = z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine((value) => value <= today)
    .catch(today)
    .parse(new URL(request.url).searchParams.get("date") ?? today);
  await Promise.all([queryClient.ensureQueryData(stockDayQuery(date)), queryClient.ensureQueryData(reconciliationQuery())]);
  return { date, canWrite: can(session, "daily-stock:write") };
}
