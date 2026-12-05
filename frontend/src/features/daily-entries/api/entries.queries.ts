import { SESSIONS, type Session } from "@milk/shared";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { currentSession, todayIso } from "../../../lib/format";
import { fetchEntrySummary, fetchRegister } from "./entries.api";

export const entryKeys = {
  all: ["entries"] as const,
  register: (date: string, session: Session) => ["entries", "register", date, session] as const,
  summary: (date: string) => ["entries", "summary", date] as const,
};

export const registerQuery = (date: string, session: Session) =>
  queryOptions({ queryKey: entryKeys.register(date, session), queryFn: () => fetchRegister(date, session) });

export const entrySummaryQuery = (date: string) =>
  queryOptions({ queryKey: entryKeys.summary(date), queryFn: () => fetchEntrySummary(date) });

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Date and session from the URL; defaults are today and the session for the time of day. */
export function registerParamsFrom(searchParams: URLSearchParams): { date: string; session: Session } {
  const today = todayIso();
  const parsed = z
    .object({
      date: z.string().regex(DATE).refine((value) => value <= today).catch(today),
      session: z.enum(SESSIONS).catch(currentSession()),
    })
    .parse({ date: searchParams.get("date") ?? today, session: searchParams.get("session") ?? currentSession() });
  return parsed;
}
