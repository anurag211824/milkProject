import {
  cowSchema, cowStatusSummarySchema, feedRecordSchema, healthRecordSchema, milkRecordSchema, productionSummarySchema,
  type Cow, type CowStatus, type CowStatusSummary, type CreateCowInput, type FeedRecord, type HealthRecord, type MilkRecord,
  type Pagination, type ProductionSummary, type UpdateCowInput,
} from "@milk/shared";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { apiGet, apiList, apiSend } from "../../../lib/axios";

type Paged<T> = Promise<{ rows: T[]; pagination: Pagination }>;

export type CowGroup = "herd" | "sold" | "dead" | "all";

/** 24 cards fill rows of 2, 3 or 4 evenly. */
const COWS_PER_PAGE = 24;

export function fetchCows(group: CowGroup, search?: string, page = 1, limit = COWS_PER_PAGE): Paged<Cow> {
  return apiList("/cows", cowSchema, {
    group: group === "herd" ? "herd" : undefined,
    status: group === "sold" || group === "dead" ? group : undefined,
    search,
    page,
    limit,
  });
}

export const fetchCow = (id: number): Promise<Cow> => apiGet(`/cows/${id}`, cowSchema);
export const fetchCowSummary = (): Promise<CowStatusSummary> => apiGet("/cows/status-summary", cowStatusSummarySchema);
export const fetchProduction = (id: number): Promise<ProductionSummary> => apiGet(`/cows/${id}/production-summary`, productionSummarySchema);
export const fetchCowMilk = (id: number, page: number): Paged<MilkRecord> => apiList(`/cows/${id}/milk-records`, milkRecordSchema, { page, limit: 30 });
export const fetchCowHealth = (id: number, page: number): Paged<HealthRecord> =>
  apiList(`/cows/${id}/health-records`, healthRecordSchema, { page, limit: 20 });
export const fetchCowFeed = (id: number, page: number): Paged<FeedRecord> => apiList(`/cows/${id}/feed-records`, feedRecordSchema, { page, limit: 20 });

export const createCow = (input: CreateCowInput): Promise<Cow> => apiSend("post", "/cows", input, cowSchema);
export const updateCow = (id: number, input: UpdateCowInput): Promise<Cow> => apiSend("patch", `/cows/${id}`, input, cowSchema);
export const setCowStatus = (id: number, status: CowStatus, note?: string): Promise<Cow> =>
  apiSend("patch", `/cows/${id}/status`, { status, note }, cowSchema);

export const cowKeys = {
  all: ["cows"] as const,
  list: (group: CowGroup, search: string, page: number) => ["cows", "list", group, search, page] as const,
  options: ["cows", "options"] as const,
  detail: (id: number) => ["cows", "detail", id] as const,
  part: (id: number, part: string, page = 1) => ["cows", "detail", id, part, page] as const,
  summary: ["cows", "summary"] as const,
};

export const cowsQuery = (group: CowGroup, search: string, page: number) =>
  queryOptions({ queryKey: cowKeys.list(group, search, page), queryFn: () => fetchCows(group, search || undefined, page) });
/** Every cow on the farm for dropdowns (the server's largest page). */
export const herdOptionsQuery = () =>
  queryOptions({ queryKey: cowKeys.options, queryFn: () => fetchCows("herd", undefined, 1, 100), staleTime: 5 * 60_000 });
export const cowQuery = (id: number) => queryOptions({ queryKey: cowKeys.detail(id), queryFn: () => fetchCow(id) });
export const cowSummaryQuery = () => queryOptions({ queryKey: cowKeys.summary, queryFn: fetchCowSummary });
export const productionQuery = (id: number) => queryOptions({ queryKey: cowKeys.part(id, "production"), queryFn: () => fetchProduction(id) });
export const cowMilkQuery = (id: number, page: number) => queryOptions({ queryKey: cowKeys.part(id, "milk", page), queryFn: () => fetchCowMilk(id, page) });
export const cowHealthQuery = (id: number, page: number) =>
  queryOptions({ queryKey: cowKeys.part(id, "health", page), queryFn: () => fetchCowHealth(id, page) });
export const cowFeedQuery = (id: number, page: number) =>
  queryOptions({ queryKey: cowKeys.part(id, "feed", page), queryFn: () => fetchCowFeed(id, page) });

export const COW_TABS = ["overview", "milk", "health", "feed"] as const;
export type CowTab = (typeof COW_TABS)[number];

export function cowTabFrom(searchParams: URLSearchParams): { tab: CowTab; page: number } {
  return z
    .object({ tab: z.enum(COW_TABS).catch("overview"), page: z.coerce.number().int().min(1).catch(1) })
    .parse({ tab: searchParams.get("tab") ?? "overview", page: searchParams.get("page") ?? 1 });
}
