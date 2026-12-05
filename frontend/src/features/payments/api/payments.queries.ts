import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import * as api from "./payments.api";

export const paymentKeys = {
  all: ["payments"] as const,
  list: (params: api.PaymentListParams) => ["payments", "list", params] as const,
  today: ["payments", "today"] as const,
  summary: ["payments", "summary"] as const,
};

export const paymentsListQuery = (params: api.PaymentListParams) =>
  queryOptions({ queryKey: paymentKeys.list(params), queryFn: () => api.fetchPayments(params) });
export const dailyReportQuery = () => queryOptions({ queryKey: paymentKeys.today, queryFn: () => api.fetchDailyReport() });
export const paymentSummaryQuery = () => queryOptions({ queryKey: paymentKeys.summary, queryFn: api.fetchPaymentSummary });

export function paymentParamsFrom(searchParams: URLSearchParams): api.PaymentListParams {
  return z
    .object({
      tab: z.enum(["all", "advances", "today"]).catch("all"),
      mode: z.enum(["cash", "upi", "bank"]).optional().catch(undefined),
      page: z.coerce.number().int().min(1).catch(1),
    })
    .parse({ tab: searchParams.get("tab") ?? "all", mode: searchParams.get("mode") ?? undefined, page: searchParams.get("page") ?? 1 });
}
