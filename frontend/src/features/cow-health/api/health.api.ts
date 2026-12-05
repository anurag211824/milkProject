import { healthRecordSchema, type CreateHealthRecordInput, type HealthRecord, type Pagination } from "@milk/shared";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { apiGet, apiList, apiSend } from "../../../lib/axios";

export const fetchSickCows = (): Promise<HealthRecord[]> => apiGet("/cow-health-records/sick-cows", z.array(healthRecordSchema));
export const fetchCheckupsDue = (): Promise<HealthRecord[]> => apiGet("/cow-health-records/upcoming-checkups", z.array(healthRecordSchema));
export const fetchHealthRecords = (page: number): Promise<{ rows: HealthRecord[]; pagination: Pagination }> =>
  apiList("/cow-health-records", healthRecordSchema, { page, limit: 25 });
export const createHealthRecord = (input: CreateHealthRecordInput): Promise<HealthRecord> =>
  apiSend("post", "/cow-health-records", input, healthRecordSchema);

export const healthKeys = {
  all: ["health"] as const,
  sick: ["health", "sick"] as const,
  due: ["health", "due"] as const,
  list: (page: number) => ["health", "list", page] as const,
};

export const sickCowsQuery = () => queryOptions({ queryKey: healthKeys.sick, queryFn: fetchSickCows });
export const checkupsDueQuery = () => queryOptions({ queryKey: healthKeys.due, queryFn: fetchCheckupsDue });
export const healthListQuery = (page: number) => queryOptions({ queryKey: healthKeys.list(page), queryFn: () => fetchHealthRecords(page) });
