import type { EmployeePaymentType, PaymentMode, PayrollMonth, PendingSalary, Role } from "@milk/shared";
import { query } from "../../db/query.js";
import { daysInclusive, endOfMonth, startOfMonth, todayInBusinessTz } from "../../kernel/dates.js";
import { dec, money } from "../../kernel/money.js";
import { earnedSalary, paidDays, pendingSalary } from "./payrollCalculator.js";

function monthStart(month?: string): string {
  return month ? `${month}-01` : startOfMonth(todayInBusinessTz());
}

/** Money paid to staff for a month, by type, by mode and by person. */
export async function monthlySummary(month?: string): Promise<PayrollMonth> {
  const first = monthStart(month);
  const rows = await query<{ employee_id: number; employee_name: string; type: EmployeePaymentType; mode: PaymentMode; amount: string }>(
    `SELECT p.employee_id, e.name AS employee_name, p.type, p.mode, sum(p.amount) AS amount
     FROM employee_payments p JOIN employees e ON e.id = p.employee_id
     WHERE p.for_month = $1 GROUP BY p.employee_id, e.name, p.type, p.mode ORDER BY e.name`,
    [first],
  );
  const sumWhere = (keep: (row: (typeof rows)[number]) => boolean) => money(rows.filter(keep).reduce((t, r) => t.plus(r.amount), dec(0)));
  const people = [...new Map(rows.map((row) => [row.employee_id, row.employee_name])).entries()];
  return {
    month: first.slice(0, 7),
    salary: sumWhere((r) => r.type === "salary"),
    advance: sumWhere((r) => r.type === "advance"),
    bonus: sumWhere((r) => r.type === "bonus"),
    total: sumWhere(() => true),
    by_mode: { cash: sumWhere((r) => r.mode === "cash"), upi: sumWhere((r) => r.mode === "upi"), bank: sumWhere((r) => r.mode === "bank") },
    employees: people.map(([id, name]) => ({
      employee_id: id,
      employee_name: name,
      salary: sumWhere((r) => r.employee_id === id && r.type === "salary"),
      advance: sumWhere((r) => r.employee_id === id && r.type === "advance"),
      bonus: sumWhere((r) => r.employee_id === id && r.type === "bonus"),
    })),
  };
}

/**
 * Salary still to pay for a month: monthly salary prorated by attendance on a calendar-day basis
 * (present 1, paid leave 1, half day 0.5, absent and unmarked 0), minus salary paid and advances for that month.
 */
export async function pending(month?: string): Promise<PendingSalary> {
  const first = monthStart(month);
  const last = endOfMonth(first);
  const days = daysInclusive(first, last);
  const rows = await query<{
    employee_id: number; employee_name: string; role: Role; monthly_salary: string;
    present: number; half_day: number; leave: number; absent: number; salary_paid: string; advances: string;
  }>(
    `SELECT e.id AS employee_id, e.name AS employee_name, e.role, e.monthly_salary,
       count(a.id) FILTER (WHERE a.status = 'present')::int AS present,
       count(a.id) FILTER (WHERE a.status = 'half_day')::int AS half_day,
       count(a.id) FILTER (WHERE a.status = 'leave')::int AS leave,
       count(a.id) FILTER (WHERE a.status = 'absent')::int AS absent,
       COALESCE((SELECT sum(amount) FROM employee_payments p WHERE p.employee_id = e.id AND p.for_month = $1 AND p.type = 'salary'), 0) AS salary_paid,
       COALESCE((SELECT sum(amount) FROM employee_payments p WHERE p.employee_id = e.id AND p.for_month = $1 AND p.type = 'advance'), 0) AS advances
     FROM employees e LEFT JOIN employee_attendance a ON a.employee_id = e.id AND a.attendance_date BETWEEN $1 AND $2
     WHERE e.role <> 'owner' AND e.monthly_salary > 0 AND e.joining_date <= $2 AND (e.leaving_date IS NULL OR e.leaving_date >= $1)
     GROUP BY e.id ORDER BY e.name`,
    [first, last],
  );
  const employees = rows.map((row) => {
    const earned = earnedSalary(row.monthly_salary, row, days);
    const owed = pendingSalary(earned, row.salary_paid, row.advances);
    return {
      employee_id: row.employee_id,
      employee_name: row.employee_name,
      role: row.role,
      monthly_salary: money(row.monthly_salary),
      paid_days: paidDays(row).toNumber(),
      marked_days: row.present + row.half_day + row.leave + row.absent,
      earned: money(earned),
      salary_paid: money(row.salary_paid),
      advances: money(row.advances),
      pending: money(owed),
    };
  });
  return {
    month: first.slice(0, 7),
    days_in_month: days,
    basis:
      "Earned = monthly salary × paid days ÷ days in the month. Present and paid leave count 1 day, half day 0.5, absent and unmarked days 0. " +
      "Pending = earned − salary already paid − advances for this month. Bonuses are extra and not deducted.",
    employees,
    total_pending: money(employees.reduce((t, e) => t.plus(e.pending > 0 ? e.pending : 0), dec(0))),
  };
}
