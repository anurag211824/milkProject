import {
  SESSIONS, dailyMilkSummarySchema, milkRecordSchema, milkSheetSchema,
  type CreateMilkRecordInput, type DailyMilkSummary, type MilkRecord, type MilkSheet, type Session, type UpdateMilkRecordInput,
} from "@milk/shared";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { apiGet, apiSend, http } from "../../../lib/axios";
import { currentSession, todayIso } from "../../../lib/format";

export const fetchMilkSheet = (date: string, session: Session): Promise<MilkSheet> =>
  apiGet("/milk-records/sheet", milkSheetSchema, { params: { date, session } });
export const fetchMilkDay = (date: string): Promise<DailyMilkSummary> =>
  apiGet("/milk-records/daily-summary", dailyMilkSummarySchema, { params: { date } });

export const saveMilk = (records: CreateMilkRecordInput[]): Promise<MilkRecord[]> =>
  apiSend("post", "/milk-records/bulk", { records }, z.array(milkRecordSchema));
export const updateMilk = (id: number, changes: UpdateMilkRecordInput): Promise<MilkRecord> =>
  apiSend("patch", `/milk-records/${id}`, changes, milkRecordSchema);
export async function deleteMilk(id: number): Promise<void> {
  await http.delete(`/milk-records/${id}`);
}

export const milkKeys = {
  all: ["milk"] as const,
  sheet: (date: string, session: Session) => ["milk", "sheet", date, session] as const,
  day: (date: string) => ["milk", "day", date] as const,
};

export const milkSheetQuery = (date: string, session: Session) =>
  queryOptions({ queryKey: milkKeys.sheet(date, session), queryFn: () => fetchMilkSheet(date, session) });
export const milkDayQuery = (date: string) => queryOptions({ queryKey: milkKeys.day(date), queryFn: () => fetchMilkDay(date) });

export function milkParamsFrom(searchParams: URLSearchParams): { date: string; session: Session } {
  const today = todayIso();
  return z
    .object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => value <= today).catch(today),
      session: z.enum(SESSIONS).catch(currentSession()),
    })
    .parse({ date: searchParams.get("date") ?? today, session: searchParams.get("session") ?? currentSession() });
}
