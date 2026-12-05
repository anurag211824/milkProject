import type { AttendanceMonth, Role } from "@milk/shared";
import { query } from "../../db/query.js";
import { daysInclusive, endOfMonth, startOfMonth, todayInBusinessTz } from "../../kernel/dates.js";

/** A month per person: present, half days, leave, absent, not marked (up to today), and the attendance rate. */
export async function monthReport(month?: string): Promise<AttendanceMonth> {
  const first = month ? `${month}-01` : startOfMonth(todayInBusinessTz());
  const last = endOfMonth(first);
  const today = todayInBusinessTz();
  const rows = await query<{
    employee_id: number; employee_name: string; role: Role; joining_date: string; leaving_date: string | null;
    present: number; half_day: number; leave: number; absent: number;
  }>(
    `SELECT e.id AS employee_id, e.name AS employee_name, e.role, e.joining_date, e.leaving_date,
       count(a.id) FILTER (WHERE a.status = 'present')::int AS present,
       count(a.id) FILTER (WHERE a.status = 'half_day')::int AS half_day,
       count(a.id) FILTER (WHERE a.status = 'leave')::int AS leave,
       count(a.id) FILTER (WHERE a.status = 'absent')::int AS absent
     FROM employees e LEFT JOIN employee_attendance a ON a.employee_id = e.id AND a.attendance_date BETWEEN $1 AND $2
     WHERE e.role <> 'owner' AND e.joining_date <= $2 AND (e.leaving_date IS NULL OR e.leaving_date >= $1)
     GROUP BY e.id ORDER BY e.name`,
    [first, last],
  );
  return {
    month: first.slice(0, 7),
    days_in_month: daysInclusive(first, last),
    employees: rows.map((row) => {
      // Days this person could have been marked: their working days in the month, up to today.
      const from = row.joining_date > first ? row.joining_date : first;
      const until = [last, today, row.leaving_date ?? last].sort()[0] ?? last;
      const expected = until >= from ? daysInclusive(from, until) : 0;
      const marked = row.present + row.half_day + row.leave + row.absent;
      const worked = row.present + row.leave + row.half_day * 0.5;
      return {
        employee_id: row.employee_id,
        employee_name: row.employee_name,
        role: row.role,
        present: row.present,
        half_day: row.half_day,
        leave: row.leave,
        absent: row.absent,
        not_marked: Math.max(0, expected - marked),
        attendance_rate: marked === 0 ? null : Math.round((worked / marked) * 1000) / 10,
      };
    }),
  };
}
