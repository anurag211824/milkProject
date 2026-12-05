import type { CustomerCalendar } from "@milk/shared";
import { ActivityGrid, type LegendItem } from "../../../components/ui/ActivityGrid";
import { levelFor, type ActivityCell } from "../../../components/ui/activityGridLayout";
import { StatStrip } from "../../../components/ui/StatStrip";
import { formatDate, formatLitres, formatMoney, formatNumber } from "../../../lib/format";

const LEGEND: readonly LegendItem[] = [
  { label: "No entry", level: 0 },
  { label: "Less", level: 1 },
  { label: "More milk", level: 4 },
  { label: "Absent", tone: "bad" },
];

function sessionText(name: string, cell: CustomerCalendar["days"][number]["morning"]): string | null {
  if (!cell) return null;
  return cell.status === "absent" ? `${name} absent` : `${name} ${formatLitres(cell.quantity)}`;
}

function cellsFor(calendar: CustomerCalendar): Map<string, ActivityCell> {
  const max = Math.max(0, ...calendar.days.map((day) => day.litres));
  return new Map(
    calendar.days.map((day) => {
      const parts = [sessionText("morning", day.morning), sessionText("evening", day.evening)].filter(Boolean).join(", ");
      if (day.litres === 0) return [day.date, { level: 0, tone: "bad", label: `Absent (${parts})` }];
      return [day.date, { level: levelFor(day.litres, max), label: `${formatLitres(day.litres)}, ${formatMoney(day.amount)} (${parts})` }];
    }),
  );
}

/** A customer's milk over the last 12 months, GitHub-style, with headline totals. */
export function CustomerActivity({ calendar }: { calendar: CustomerCalendar }) {
  const { totals } = calendar;
  return (
    <>
      <StatStrip
        label="Milk in the last 12 months"
        stats={[
          { label: "Days with milk", value: formatNumber(totals.days_with_milk), tone: "success" },
          { label: "Litres", value: formatLitres(totals.litres) },
          { label: "Value", value: formatMoney(totals.amount) },
          { label: "Absent sessions", value: formatNumber(totals.absent_sessions), tone: totals.absent_sessions > 0 ? "danger" : "default" },
        ]}
      />
      <ActivityGrid
        start={calendar.start_date}
        end={calendar.end_date}
        cells={cellsFor(calendar)}
        legend={LEGEND}
        caption={`Milk taken from ${formatDate(calendar.start_date)} to ${formatDate(calendar.end_date)}`}
        emptyLabel="No entry"
      />
    </>
  );
}
