import { SESSIONS, type Session } from "@milk/shared";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { currentSession, todayIso } from "../../../lib/format";
import { fetchDayList, fetchDeliverySummary, type DeliveryTab } from "./deliveries.api";

export const deliveryKeys = {
  all: ["deliveries"] as const,
  day: (tab: DeliveryTab, date: string, session: Session | "all") => ["deliveries", "day", tab, date, session] as const,
  summary: (date: string) => ["deliveries", "summary", date] as const,
};

export const dayListQuery = (tab: DeliveryTab, date: string, session: Session | "all") =>
  queryOptions({
    queryKey: deliveryKeys.day(tab, date, session),
    queryFn: () => fetchDayList(tab, date, session === "all" ? undefined : session),
    refetchInterval: 60_000,
  });

export const deliverySummaryQuery = (date: string) =>
  queryOptions({ queryKey: deliveryKeys.summary(date), queryFn: () => fetchDeliverySummary(date), refetchInterval: 60_000 });

export interface DeliveryParams {
  tab: DeliveryTab;
  date: string;
  session: Session | "all";
}

export function deliveryParamsFrom(searchParams: URLSearchParams): DeliveryParams {
  const today = todayIso();
  return z
    .object({
      tab: z.enum(["home", "pickup"]).catch("home"),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => value <= today).catch(today),
      session: z.enum([...SESSIONS, "all"]).catch(currentSession()),
    })
    .parse({ tab: searchParams.get("tab") ?? "home", date: searchParams.get("date") ?? today, session: searchParams.get("session") ?? currentSession() });
}
