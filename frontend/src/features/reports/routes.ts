import { REPORT_KEYS, REPORTS, type ReportKey } from "@milk/shared";
import type { LoaderFunctionArgs } from "react-router";
import { z } from "zod";
import { can, requirePermission, type AppSession } from "../../app/guards";
import { queryClient } from "../../lib/queryClient";
import { reportQuery, type ReportParams } from "./api/reports.api";

const dateParam = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined);
const monthParam = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional().catch(undefined);
const idParam = z.coerce.number().int().positive().optional().catch(undefined);

/** Reports this person may open: money reports need reports:financial. */
export function reportsFor(session: Pick<AppSession, "permissions">): ReportKey[] {
  return REPORT_KEYS.filter((key) => REPORTS[key].access !== "financial" || can(session, "reports:financial"));
}

/** ?report=&startDate=&endDate=&month=&customer_id= with anything invalid dropped. */
export function reportParams(searchParams: URLSearchParams, allowed: readonly ReportKey[]): ReportParams {
  const fallback = allowed[0] ?? "daily-milk-production";
  const key = z.enum(REPORT_KEYS).catch(fallback).parse(searchParams.get("report") ?? fallback);
  let startDate = dateParam.parse(searchParams.get("startDate") ?? undefined);
  let endDate = dateParam.parse(searchParams.get("endDate") ?? undefined);
  if (startDate && endDate && startDate > endDate) [startDate, endDate] = [endDate, startDate];
  return {
    report: allowed.includes(key) ? key : fallback,
    startDate,
    endDate,
    month: monthParam.parse(searchParams.get("month") ?? undefined),
    customer_id: idParam.parse(searchParams.get("customer_id") ?? undefined),
  };
}

export const needsPick = (params: ReportParams) => REPORTS[params.report].needsCustomer === true && params.customer_id === undefined;

export async function reportsLoader({ request }: LoaderFunctionArgs) {
  const session = await requirePermission(request, "reports:financial", "reports:operational");
  const allowed = reportsFor(session);
  const params = reportParams(new URL(request.url).searchParams, allowed);
  if (!needsPick(params)) await queryClient.ensureQueryData(reportQuery(params));
  return { allowed };
}
