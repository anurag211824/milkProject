import { REPORTS } from "@milk/shared";
import { SegmentedControl } from "../../../components/ui/SegmentedControl";
import { TextInput } from "../../../components/ui/TextInput";
import { addDaysIso } from "../../../lib/dates";
import { todayIso } from "../../../lib/format";
import type { ReportParams } from "../api/reports.api";
import "./ReportPeriod.css";

type Preset = "this-month" | "last-month" | "last-30" | "custom";

function previousMonth(today: string): string {
  return addDaysIso(`${today.slice(0, 7)}-01`, -1).slice(0, 7);
}

function presetOf(params: ReportParams, today: string): Preset {
  if (!params.startDate && !params.endDate && !params.month) return "this-month";
  if (!params.startDate && !params.endDate && params.month === previousMonth(today)) return "last-month";
  if (params.startDate === addDaysIso(today, -29) && params.endDate === today) return "last-30";
  return "custom";
}

/** Quick choices (this month, last month, last 30 days) or two dates; month reports take a month. */
export function ReportPeriod({ params, onChange }: { params: ReportParams; onChange: (changes: Partial<Record<"startDate" | "endDate" | "month", string | undefined>>) => void }) {
  const today = todayIso();
  const kind = REPORTS[params.report].period;
  if (kind === "none") return <p className="report-period__note">As of today</p>;
  if (kind === "month") {
    return (
      <label className="report-period__month">
        <span>Month</span>
        <TextInput type="month" value={params.month ?? today.slice(0, 7)} max={today.slice(0, 7)} onChange={(event) => event.target.value && onChange({ month: event.target.value })} />
      </label>
    );
  }
  const preset = presetOf(params, today);
  function choose(next: Preset) {
    if (next === "this-month") onChange({ startDate: undefined, endDate: undefined, month: undefined });
    if (next === "last-month") onChange({ startDate: undefined, endDate: undefined, month: previousMonth(today) });
    if (next === "last-30") onChange({ startDate: addDaysIso(today, -29), endDate: today, month: undefined });
    if (next === "custom") onChange({ startDate: params.startDate ?? `${today.slice(0, 7)}-01`, endDate: params.endDate ?? today, month: undefined });
  }
  return (
    <div className="report-period">
      <SegmentedControl<Preset>
        label="Period"
        value={preset}
        options={[
          { value: "this-month", label: "This month" }, { value: "last-month", label: "Last month" },
          { value: "last-30", label: "Last 30 days" }, { value: "custom", label: "Pick dates" },
        ]}
        onChange={choose}
      />
      {preset === "custom" && (
        <div className="report-period__dates">
          <label>
            <span>From</span>
            <TextInput type="date" value={params.startDate ?? ""} max={today} onChange={(event) => event.target.value && onChange({ startDate: event.target.value, month: undefined })} />
          </label>
          <label>
            <span>To</span>
            <TextInput type="date" value={params.endDate ?? ""} max={today} onChange={(event) => event.target.value && onChange({ endDate: event.target.value, month: undefined })} />
          </label>
        </div>
      )}
    </div>
  );
}
