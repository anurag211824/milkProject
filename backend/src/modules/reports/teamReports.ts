import { ROLE_LABELS, type Role } from "@milk/shared";
import { query } from "../../db/query.js";
import { dec, litres, money } from "../../kernel/money.js";
import { hasPermission } from "../../kernel/permissions.js";
import { monthReport } from "../attendance/attendanceMonth.js";
import { monthlySummary, pending } from "../employee-payments/payroll.service.js";
import { col, stat, type ReportBuilder } from "./reportKit.js";

export const payroll: ReportBuilder = async ({ period }) => {
  const month = period.start.slice(0, 7);
  const due = await pending(month);
  const paid = await monthlySummary(month);
  const bonus = new Map(paid.employees.map((e) => [e.employee_id, e.bonus]));
  return {
    basis: due.basis,
    summary: [
      stat("Earned", money(due.employees.reduce((t, e) => t.plus(e.earned), dec(0))), "money"),
      stat("Salary paid", paid.salary, "money"),
      stat("Advances", paid.advance, "money"),
      stat("Bonuses", paid.bonus, "money"),
      stat("Still to pay", due.total_pending, "money"),
    ],
    columns: [
      col("employee_name", "Person", "text", { to: "staff", id_key: "employee_id" }), col("role", "Job", "text"),
      col("monthly_salary", "Monthly salary", "money"), col("paid_days", "Days paid", "number"), col("earned", "Earned", "money"),
      col("salary_paid", "Salary paid", "money"), col("advances", "Advances", "money"), col("bonus", "Bonus", "money"), col("pending", "Still to pay", "money"),
    ],
    rows: due.employees.map((e) => ({
      employee_id: e.employee_id, employee_name: e.employee_name, role: ROLE_LABELS[e.role], monthly_salary: e.monthly_salary,
      paid_days: e.paid_days, earned: e.earned, salary_paid: e.salary_paid, advances: e.advances, bonus: bonus.get(e.employee_id) ?? 0, pending: e.pending,
    })),
  };
};

export const attendance: ReportBuilder = async ({ period }) => {
  const report = await monthReport(period.start.slice(0, 7));
  const rated = report.employees.filter((e) => e.attendance_rate !== null);
  return {
    basis: "Attendance rate = (present + leave + half day ÷ 2) ÷ days marked. Days not marked are counted separately.",
    summary: [
      stat("People", report.employees.length, "number"),
      stat("Average attendance", rated.length === 0 ? 0 : Math.round((rated.reduce((t, e) => t + (e.attendance_rate ?? 0), 0) / rated.length) * 10) / 10, "percent"),
      stat("Days absent", report.employees.reduce((n, e) => n + e.absent, 0), "number"),
      stat("Days not marked", report.employees.reduce((n, e) => n + e.not_marked, 0), "number"),
    ],
    columns: [
      col("employee_name", "Person", "text", { to: "staff", id_key: "employee_id" }), col("role", "Job", "text"), col("present", "Present", "number"),
      col("half_day", "Half day", "number"), col("leave", "Leave", "number"), col("absent", "Absent", "number"),
      col("not_marked", "Not marked", "number"), col("rate", "Attendance", "percent"),
    ],
    rows: report.employees.map((e) => ({
      employee_id: e.employee_id, employee_name: e.employee_name, role: ROLE_LABELS[e.role], present: e.present, half_day: e.half_day,
      leave: e.leave, absent: e.absent, not_marked: e.not_marked, rate: e.attendance_rate,
    })),
  };
};

export const employeePerformance: ReportBuilder = async ({ period, viewer }) => {
  const rows = await query<{
    employee_id: number; employee_name: string; role: Role; worked: string | null; marked: number; deliveries: number; litres_delivered: string;
    milkings: number; litres_milked: string; checks: number; collected: string;
  }>(
    `SELECT e.id AS employee_id, e.name AS employee_name, e.role,
       (SELECT sum(CASE a.status WHEN 'present' THEN 1 WHEN 'leave' THEN 1 WHEN 'half_day' THEN 0.5 ELSE 0 END) FROM employee_attendance a
          WHERE a.employee_id = e.id AND a.attendance_date BETWEEN $1 AND $2) AS worked,
       (SELECT count(*) FROM employee_attendance a WHERE a.employee_id = e.id AND a.attendance_date BETWEEN $1 AND $2)::int AS marked,
       (SELECT count(*) FROM daily_entries d WHERE d.delivered_by = e.id AND d.entry_date BETWEEN $1 AND $2 AND d.delivered_at IS NOT NULL)::int AS deliveries,
       (SELECT COALESCE(sum(d.milk_quantity), 0) FROM daily_entries d WHERE d.delivered_by = e.id AND d.entry_date BETWEEN $1 AND $2 AND d.delivered_at IS NOT NULL) AS litres_delivered,
       (SELECT count(*) FROM daily_milk_records m WHERE m.recorded_by = e.id AND m.record_date BETWEEN $1 AND $2)::int AS milkings,
       (SELECT COALESCE(sum(m.quantity_liters), 0) FROM daily_milk_records m WHERE m.recorded_by = e.id AND m.record_date BETWEEN $1 AND $2) AS litres_milked,
       (SELECT count(*) FROM cow_health_records h WHERE h.vet_id = e.id AND h.checked_on BETWEEN $1 AND $2)::int AS checks,
       (SELECT COALESCE(sum(p.amount), 0) FROM effective_payments p WHERE p.received_by = e.id AND p.paid_on BETWEEN $1 AND $2) AS collected
     FROM employees e
     WHERE e.role <> 'owner' AND e.joining_date <= $2 AND (e.leaving_date IS NULL OR e.leaving_date >= $1)
     ORDER BY CASE e.role WHEN 'manager' THEN 0 WHEN 'supervisor' THEN 1 ELSE 2 END, e.name`,
    [period.start, period.end],
  );
  const showMoney = hasPermission(viewer, "reports:financial");
  return {
    basis:
      "Work recorded in the app for each person: attendance rate over days marked, deliveries marked done, milk records entered" +
      (showMoney ? ", vet checks and money received by them (reversed payments left out)." : " and vet checks."),
    summary: [
      stat("People", rows.length, "number"),
      stat("Deliveries done", rows.reduce((n, r) => n + r.deliveries, 0), "number"),
      stat("Milkings recorded", rows.reduce((n, r) => n + r.milkings, 0), "number"),
    ],
    columns: [
      col("employee_name", "Person", "text", { to: "staff", id_key: "employee_id" }), col("role", "Job", "text"), col("days", "Days worked", "number"),
      col("rate", "Attendance", "percent"), col("deliveries", "Deliveries", "number"), col("litres_delivered", "Litres delivered", "litres"),
      col("milkings", "Milkings", "number"), col("litres_milked", "Litres milked", "litres"), col("checks", "Vet checks", "number"),
      ...(showMoney ? [col("collected", "Money received", "money")] : []),
    ],
    rows: rows.map((r) => ({
      employee_id: r.employee_id, employee_name: r.employee_name, role: ROLE_LABELS[r.role], days: Number(r.worked ?? 0),
      rate: r.marked === 0 ? null : Math.round((Number(r.worked ?? 0) / r.marked) * 1000) / 10, deliveries: r.deliveries,
      litres_delivered: litres(r.litres_delivered), milkings: r.milkings, litres_milked: litres(r.litres_milked), checks: r.checks,
      ...(showMoney ? { collected: money(r.collected) } : {}),
    })),
  };
};
