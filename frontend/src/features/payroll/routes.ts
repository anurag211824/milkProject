import type { LoaderFunctionArgs } from "react-router";
import { z } from "zod";
import { can, requirePermission } from "../../app/guards";
import { todayIso } from "../../lib/format";
import { pageParam } from "../../lib/pageParam";
import { queryClient } from "../../lib/queryClient";
import { monthPaymentsQuery, payrollMonthQuery, pendingQuery } from "./api/payroll.api";

/** ?month=YYYY-MM, never after this month. */
export function payrollMonthParam(searchParams: URLSearchParams, today = todayIso()): string {
  const current = today.slice(0, 7);
  const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).catch(current).parse(searchParams.get("month") ?? current);
  return month > current ? current : month;
}

export async function payrollLoader({ request }: LoaderFunctionArgs) {
  const session = await requirePermission(request, "employee-payments:read");
  const searchParams = new URL(request.url).searchParams;
  const month = payrollMonthParam(searchParams);
  await Promise.all([
    queryClient.ensureQueryData(pendingQuery(month)),
    queryClient.ensureQueryData(payrollMonthQuery(month)),
    queryClient.ensureQueryData(monthPaymentsQuery(month, pageParam(searchParams))),
  ]);
  return { canWrite: can(session, "employee-payments:write") };
}
