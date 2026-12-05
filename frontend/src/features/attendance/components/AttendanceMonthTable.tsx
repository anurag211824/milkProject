import { ROLE_LABELS, type AttendanceMonth } from "@milk/shared";
import { CalendarDays } from "lucide-react";
import { Link } from "react-router";
import { Chip } from "../../../components/ui/Chip";
import { DataTable, type Column } from "../../../components/ui/DataTable";
import { EmptyState } from "../../../components/ui/EmptyState";

type Row = AttendanceMonth["employees"][number];

/** A month per person: days present, half, leave, absent, still unmarked, and the rate. */
export function AttendanceMonthTable({ month }: { month: AttendanceMonth }) {
  const columns: Column<Row>[] = [
    {
      key: "who",
      header: "Person",
      primary: true,
      cell: (r) => (
        <span>
          <Link to={`/staff/${r.employee_id}`}>{r.employee_name}</Link> <small>{ROLE_LABELS[r.role]}</small>
        </span>
      ),
    },
    { key: "present", header: "Present", align: "end", cell: (r) => <span className="num">{r.present}</span> },
    { key: "half", header: "Half day", align: "end", cell: (r) => <span className="num">{r.half_day}</span> },
    { key: "leave", header: "Leave", align: "end", cell: (r) => <span className="num">{r.leave}</span> },
    { key: "absent", header: "Absent", align: "end", cell: (r) => <span className="num">{r.absent}</span> },
    { key: "unmarked", header: "Not marked", align: "end", cell: (r) => (r.not_marked > 0 ? <Chip tone="warning">{r.not_marked}</Chip> : <span className="num">0</span>) },
    {
      key: "rate",
      header: "Attendance",
      align: "end",
      cell: (r) => <strong className="num">{r.attendance_rate === null ? "–" : `${r.attendance_rate}%`}</strong>,
    },
  ];
  if (month.employees.length === 0) return <EmptyState icon={CalendarDays} title="Nobody worked here this month" />;
  return <DataTable caption="Monthly attendance" columns={columns} rows={month.employees} rowKey={(r) => r.employee_id} />;
}
