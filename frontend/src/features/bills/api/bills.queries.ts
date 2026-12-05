import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import * as api from "./bills.api";

export const billKeys = {
  all: ["bills"] as const,
  list: (params: api.BillListParams) => ["bills", "list", params] as const,
  detail: (id: number) => ["bills", "detail", id] as const,
  part: (id: number, part: string) => ["bills", "detail", id, part] as const,
  summary: ["bills", "summary"] as const,
  openOf: (customerId: number) => ["bills", "open-of", customerId] as const,
  preview: (customerId: number, start: string | undefined, end: string | undefined) => ["bills", "preview", customerId, start ?? "", end ?? ""] as const,
};

export const billsListQuery = (params: api.BillListParams) => queryOptions({ queryKey: billKeys.list(params), queryFn: () => api.fetchBills(params) });
export const billQuery = (id: number) => queryOptions({ queryKey: billKeys.detail(id), queryFn: () => api.fetchBill(id) });
export const billEntriesQuery = (id: number) => queryOptions({ queryKey: billKeys.part(id, "entries"), queryFn: () => api.fetchBillEntries(id) });
export const billPaymentsQuery = (id: number) => queryOptions({ queryKey: billKeys.part(id, "payments"), queryFn: () => api.fetchBillPayments(id) });
export const billsSummaryQuery = () => queryOptions({ queryKey: billKeys.summary, queryFn: api.fetchBillsSummary });
export const openBillsOfQuery = (customerId: number) => queryOptions({ queryKey: billKeys.openOf(customerId), queryFn: () => api.fetchOpenBillsOf(customerId) });

/** Preview is a read: cached per customer and period, never retried on validation errors. */
export const billPreviewQuery = (customerId: number, start?: string, end?: string) =>
  queryOptions({
    queryKey: billKeys.preview(customerId, start, end),
    queryFn: () => api.previewBill({ customer_id: customerId, start_date: start, end_date: end }),
    staleTime: 0,
  });

export function billParamsFrom(searchParams: URLSearchParams): api.BillListParams {
  const parsed = z
    .object({
      state: z.enum(["open", "overdue", "paid", "cancelled", "all"]).catch("open"),
      search: z.string().trim().max(100).optional().catch(undefined),
      page: z.coerce.number().int().min(1).catch(1),
    })
    .parse({ state: searchParams.get("state") ?? "open", search: searchParams.get("search") ?? undefined, page: searchParams.get("page") ?? 1 });
  return { ...parsed, search: parsed.search || undefined };
}
