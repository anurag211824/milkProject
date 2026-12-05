import type { LoaderFunctionArgs } from "react-router";
import { can, requirePermission } from "../../app/guards";
import { queryClient } from "../../lib/queryClient";
import { dailyReportQuery, paymentParamsFrom, paymentsListQuery, paymentSummaryQuery } from "./api/payments.queries";

export async function paymentsLoader({ request }: LoaderFunctionArgs) {
  const session = await requirePermission(request, "payments:read", "payments:own");
  const seesAll = can(session, "payments:read");
  const params = paymentParamsFrom(new URL(request.url).searchParams);
  const tab = seesAll ? params.tab : "all";
  await Promise.all([
    tab === "today" ? queryClient.ensureQueryData(dailyReportQuery()) : queryClient.ensureQueryData(paymentsListQuery({ ...params, tab })),
    seesAll ? queryClient.ensureQueryData(paymentSummaryQuery()) : Promise.resolve(null),
  ]);
  return {
    tab,
    seesAll,
    canRecord: can(session, "payments:write"),
    canReverse: can(session, "payments:reverse"),
  };
}
