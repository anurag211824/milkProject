import {
  dashboardCollectionsSchema, dashboardMilkProductionSchema, dashboardSummarySchema,
  type DashboardCollections, type DashboardMilkProduction, type DashboardSummary,
} from "@milk/shared";
import { queryOptions } from "@tanstack/react-query";
import { apiGet } from "../../../lib/axios";

export const fetchDashboard = (): Promise<DashboardSummary> => apiGet("/dashboard/summary", dashboardSummarySchema);
export const fetchMilkChart = (): Promise<DashboardMilkProduction> => apiGet("/dashboard/milk-production", dashboardMilkProductionSchema);
export const fetchCollectionsChart = (): Promise<DashboardCollections> => apiGet("/dashboard/collections", dashboardCollectionsSchema);

export const dashboardKeys = {
  all: ["dashboard"] as const,
  summary: ["dashboard", "summary"] as const,
  milk: ["dashboard", "milk"] as const,
  collections: ["dashboard", "collections"] as const,
};

/** The home screen refreshes itself every two minutes so alerts clear as work gets done. */
export const dashboardQuery = () =>
  queryOptions({ queryKey: dashboardKeys.summary, queryFn: fetchDashboard, staleTime: 30_000, refetchInterval: 120_000 });
export const milkChartQuery = () => queryOptions({ queryKey: dashboardKeys.milk, queryFn: fetchMilkChart, staleTime: 5 * 60_000 });
export const collectionsChartQuery = () => queryOptions({ queryKey: dashboardKeys.collections, queryFn: fetchCollectionsChart, staleTime: 5 * 60_000 });
