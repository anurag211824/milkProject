import { auditFiltersSchema, auditLogSchema, type AuditFilters, type AuditLog, type Pagination } from "@milk/shared";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { apiGet, apiList } from "../../../lib/axios";

export interface ActivityParams {
  entity: string;
  actor: number | null;
  startDate: string;
  endDate: string;
  page: number;
}

export function fetchActivity(params: ActivityParams): Promise<{ rows: AuditLog[]; pagination: Pagination }> {
  return apiList("/audit-logs", auditLogSchema, {
    entity: params.entity || undefined,
    actor_id: params.actor ?? undefined,
    startDate: params.startDate || undefined,
    endDate: params.endDate || undefined,
    page: params.page,
    limit: 30,
  });
}

export const fetchActivityFilters = (): Promise<AuditFilters> => apiGet("/audit-logs/filters", auditFiltersSchema);

export const activityKeys = {
  all: ["activity"] as const,
  list: (p: ActivityParams) => ["activity", "list", p.entity, p.actor ?? 0, p.startDate, p.endDate, p.page] as const,
  filters: ["activity", "filters"] as const,
};

export const activityQuery = (params: ActivityParams) => queryOptions({ queryKey: activityKeys.list(params), queryFn: () => fetchActivity(params) });
export const activityFiltersQuery = () => queryOptions({ queryKey: activityKeys.filters, queryFn: fetchActivityFilters, staleTime: 60_000 });

const dateParam = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).catch("");

export function activityParams(searchParams: URLSearchParams): ActivityParams {
  return {
    entity: z.string().max(50).catch("").parse(searchParams.get("entity") ?? ""),
    actor: z.coerce.number().int().positive().nullable().catch(null).parse(searchParams.get("actor")),
    startDate: dateParam.parse(searchParams.get("startDate") ?? ""),
    endDate: dateParam.parse(searchParams.get("endDate") ?? ""),
    page: z.coerce.number().int().min(1).catch(1).parse(searchParams.get("page") ?? 1),
  };
}
