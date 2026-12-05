import type { ProductionSummary } from "@milk/shared";
import { ActivityGrid, type LegendItem } from "../../../components/ui/ActivityGrid";
import { levelFor, type ActivityCell } from "../../../components/ui/activityGridLayout";
import { StatStrip } from "../../../components/ui/StatStrip";
import { formatDate, formatLitres } from "../../../lib/format";

const LEGEND: readonly LegendItem[] = [
  { label: "No record", level: 0 },
  { label: "Less", level: 1 },
  { label: "More milk", level: 4 },
  { label: "Dry", tone: "info" },
  { label: "No milk", tone: "bad" },
];

function cellsFor(summary: ProductionSummary): Map<string, ActivityCell> {
  const max = Math.max(0, ...summary.days.map((day) => day.litres));
  return new Map(
    summary.days.map((day) => {
      const parts = [day.morning === null ? null : `morning ${formatLitres(day.morning)}`, day.evening === null ? null : `evening ${formatLitres(day.evening)}`]
        .filter(Boolean)
        .join(", ");
      if (day.litres === 0) {
        const dry = day.no_milk_reason?.toLowerCase().includes("dry") ?? false;
        return [day.date, { level: 0, tone: dry ? "info" : "bad", label: day.no_milk_reason ?? "No milk" }];
      }
      return [day.date, { level: levelFor(day.litres, max), label: `${formatLitres(day.litres)} (${parts})` }];
    }),
  );
}

/** The cow's milk over 12 months, GitHub-style, with her key numbers. */
export function CowProduction({ summary }: { summary: ProductionSummary }) {
  const change = summary.last_7_days - summary.previous_7_days;
  return (
    <>
      <StatStrip
        label="Production"
        stats={[
          { label: "Average per day", value: formatLitres(summary.average_per_day), tone: "success" },
          { label: "Last 7 days", value: formatLitres(summary.last_7_days), tone: change < 0 ? "danger" : "default" },
          { label: "Week before", value: formatLitres(summary.previous_7_days) },
          { label: "Best day", value: summary.best_day ? `${formatLitres(summary.best_day.litres)}` : "–" },
          { label: "No-milk sessions", value: String(summary.no_milk_sessions) },
        ]}
      />
      <ActivityGrid
        start={summary.start_date}
        end={summary.end_date}
        cells={cellsFor(summary)}
        legend={LEGEND}
        caption={`Milk from ${formatDate(summary.start_date)} to ${formatDate(summary.end_date)}`}
        emptyLabel="No record"
      />
    </>
  );
}
