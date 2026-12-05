import {
  entrySchema, entrySummarySchema, planSchema, registerSchema,
  type CreateEntryInput, type Entry, type EntrySummary, type Plan, type Register, type Session, type UpdateEntryInput,
} from "@milk/shared";
import { z } from "zod";
import { apiGet, apiList, apiSend, http } from "../../../lib/axios";

export const fetchRegister = (date: string, session: Session): Promise<Register> =>
  apiGet("/daily-entries/register", registerSchema, { params: { date, session } });

export const fetchEntrySummary = (date: string): Promise<EntrySummary> =>
  apiGet("/daily-entries/summary", entrySummarySchema, { params: { date } });

export const saveEntries = (entries: CreateEntryInput[]): Promise<Entry[]> =>
  apiSend("post", "/daily-entries/bulk", { entries }, z.array(entrySchema));

export const addEntry = (entry: CreateEntryInput): Promise<Entry> => apiSend("post", "/daily-entries", entry, entrySchema);

export const updateEntry = (id: number, changes: UpdateEntryInput): Promise<Entry> =>
  apiSend("patch", `/daily-entries/${id}`, changes, entrySchema);

/** DELETE answers 204 with no body, so there is no envelope to parse. */
export async function deleteEntry(id: number): Promise<void> {
  await http.delete(`/daily-entries/${id}`);
}

/** Customers with a plan on the date, for adding someone who is not in this session's list. */
export async function searchPlans(date: string, search: string): Promise<Plan[]> {
  const { rows } = await apiList("/customer-plans/active", planSchema, { date, search: search || undefined, limit: 20 });
  return rows;
}
