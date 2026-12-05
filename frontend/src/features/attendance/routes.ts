import type { LoaderFunctionArgs } from "react-router";
import { z } from "zod";
import { can, requirePermission } from "../../app/guards";
import { todayIso } from "../../lib/format";
import { queryClient } from "../../lib/queryClient";
import { attendanceDayQuery, attendanceMonthQuery } from "./api/attendance.api";

export type AttendanceView = "day" | "month";

/** ?view=day|month, ?date=YYYY-MM-DD (not after today), ?month=YYYY-MM (not after this month). */
export function attendanceParams(searchParams: URLSearchParams, today = todayIso()) {
  const parsed = z
    .object({
      view: z.enum(["day", "month"]).catch("day"),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).catch(today),
      month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).catch(today.slice(0, 7)),
    })
    .parse({
      view: searchParams.get("view") ?? "day",
      date: searchParams.get("date") ?? today,
      month: searchParams.get("month") ?? today.slice(0, 7),
    });
  return {
    view: parsed.view,
    date: parsed.date > today ? today : parsed.date,
    month: parsed.month > today.slice(0, 7) ? today.slice(0, 7) : parsed.month,
  };
}

export async function attendanceLoader({ request }: LoaderFunctionArgs) {
  const session = await requirePermission(request, "attendance:read");
  const params = attendanceParams(new URL(request.url).searchParams);
  if (params.view === "day") await queryClient.ensureQueryData(attendanceDayQuery(params.date));
  else await queryClient.ensureQueryData(attendanceMonthQuery(params.month));
  return { canWrite: can(session, "attendance:write") };
}
