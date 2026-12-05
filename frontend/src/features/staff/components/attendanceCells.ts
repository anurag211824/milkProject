import type { AttendanceHistory, AttendanceStatus } from "@milk/shared";
import type { ActivityCell } from "../../../components/ui/activityGridLayout";
import type { LegendItem } from "../../../components/ui/ActivityGrid";

const CELL: Readonly<Record<AttendanceStatus, Omit<ActivityCell, "label"> & { label: string }>> = {
  present: { level: 4, label: "Present" },
  half_day: { level: 2, label: "Half day" },
  leave: { level: 0, tone: "info", label: "Leave" },
  absent: { level: 0, tone: "bad", label: "Absent" },
};

export const ATTENDANCE_LEGEND: readonly LegendItem[] = [
  { label: "Not marked", level: 0 },
  { label: "Present", level: 4 },
  { label: "Half day", level: 2 },
  { label: "Leave", tone: "info" },
  { label: "Absent", tone: "bad" },
];

export function attendanceCells(history: AttendanceHistory): Map<string, ActivityCell> {
  return new Map(
    history.days.map((day) => {
      const base = CELL[day.status];
      return [day.date, { ...base, label: day.note ? `${base.label} (${day.note})` : base.label }];
    }),
  );
}
