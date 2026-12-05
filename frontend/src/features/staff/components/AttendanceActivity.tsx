import type { AttendanceHistory } from "@milk/shared";
import { ActivityGrid } from "../../../components/ui/ActivityGrid";
import { StatStrip } from "../../../components/ui/StatStrip";
import { monthLong } from "../../../lib/dates";
import { formatDate, formatNumber } from "../../../lib/format";
import { ATTENDANCE_LEGEND, attendanceCells } from "./attendanceCells";
import "./AttendanceActivity.css";

/** Attendance at a glance: headline numbers, a 12-month grid, then month by month. */
export function AttendanceActivity({ history }: { history: AttendanceHistory }) {
  const { totals } = history;
  return (
    <div className="attendance-activity">
      <StatStrip
        label="Attendance totals"
        stats={[
          { label: "Attendance", value: `${totals.attendance_rate}%`, tone: totals.attendance_rate >= 90 ? "success" : "accent" },
          { label: "Present", value: formatNumber(totals.present), tone: "success" },
          { label: "Half days", value: formatNumber(totals.half_day) },
          { label: "Leave", value: formatNumber(totals.leave), tone: "info" },
          { label: "Absent", value: formatNumber(totals.absent), tone: totals.absent > 0 ? "danger" : "default" },
        ]}
      />
      <ActivityGrid
        start={history.start_date}
        end={history.end_date}
        cells={attendanceCells(history)}
        legend={ATTENDANCE_LEGEND}
        caption={`Attendance from ${formatDate(history.start_date)} to ${formatDate(history.end_date)}`}
        emptyLabel="Not marked"
      />
      {history.months.length > 0 && (
        <div className="attendance-activity__table">
          <table className="attendance-activity__months">
            <caption className="visually-hidden">Attendance by month</caption>
            <thead>
              <tr>
                <th scope="col">Month</th>
                <th scope="col">Present</th>
                <th scope="col">Half day</th>
                <th scope="col">Leave</th>
                <th scope="col">Absent</th>
              </tr>
            </thead>
            <tbody>
              {[...history.months].reverse().map((month) => (
                <tr key={month.month}>
                  <th scope="row">{monthLong(month.month)}</th>
                  <td className="num">{month.present}</td>
                  <td className="num">{month.half_day}</td>
                  <td className="num">{month.leave}</td>
                  <td className="num" data-bad={month.absent > 0 || undefined}>{month.absent}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
