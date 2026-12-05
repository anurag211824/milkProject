import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import * as api from "./customers.api";

export const customerKeys = {
  all: ["customers"] as const,
  list: (params: api.CustomerListParams) => ["customers", "list", params] as const,
  detail: (id: number) => ["customers", "detail", id] as const,
  part: (id: number, part: string, page = 1) => ["customers", "detail", id, part, page] as const,
};

export const customersListQuery = (params: api.CustomerListParams) =>
  queryOptions({ queryKey: customerKeys.list(params), queryFn: () => api.fetchCustomers(params) });

export const customerQuery = (id: number) => queryOptions({ queryKey: customerKeys.detail(id), queryFn: () => api.fetchCustomer(id) });
export const customerCalendarQuery = (id: number) =>
  queryOptions({ queryKey: customerKeys.part(id, "calendar"), queryFn: () => api.fetchCustomerCalendar(id) });
export const customerPlansQuery = (id: number) =>
  queryOptions({ queryKey: customerKeys.part(id, "plans"), queryFn: () => api.fetchCustomerPlans(id) });
export const customerEntriesQuery = (id: number, page: number) =>
  queryOptions({ queryKey: customerKeys.part(id, "entries", page), queryFn: () => api.fetchCustomerEntries(id, page) });
export const customerBillsQuery = (id: number, page: number) =>
  queryOptions({ queryKey: customerKeys.part(id, "bills", page), queryFn: () => api.fetchCustomerBills(id, page) });
export const customerPaymentsQuery = (id: number, page: number) =>
  queryOptions({ queryKey: customerKeys.part(id, "payments", page), queryFn: () => api.fetchCustomerPayments(id, page) });
export const customerLedgerQuery = (id: number) =>
  queryOptions({ queryKey: customerKeys.part(id, "ledger"), queryFn: () => api.fetchLedger(id) });

const listParams = z.object({
  search: z.string().trim().max(100).optional().catch(undefined),
  status: z.enum(["active", "inactive", "all"]).catch("active"),
  delivery: z.enum(["home_delivery", "pickup"]).optional().catch(undefined),
  page: z.coerce.number().int().min(1).catch(1),
});

export function customerParamsFrom(searchParams: URLSearchParams): api.CustomerListParams {
  const parsed = listParams.parse({
    search: searchParams.get("search") ?? undefined,
    status: searchParams.get("status") ?? "active",
    delivery: searchParams.get("delivery") ?? undefined,
    page: searchParams.get("page") ?? 1,
  });
  return { ...parsed, search: parsed.search || undefined };
}

export const CUSTOMER_TABS = ["overview", "plans", "entries", "bills", "payments", "ledger"] as const;
export type CustomerTab = (typeof CUSTOMER_TABS)[number];

export function customerTabFrom(searchParams: URLSearchParams): { tab: CustomerTab; page: number } {
  return z
    .object({ tab: z.enum(CUSTOMER_TABS).catch("overview"), page: z.coerce.number().int().min(1).catch(1) })
    .parse({ tab: searchParams.get("tab") ?? "overview", page: searchParams.get("page") ?? 1 });
}
