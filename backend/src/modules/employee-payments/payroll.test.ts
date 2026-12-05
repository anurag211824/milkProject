import { describe, expect, it } from "vitest";
import { queryOne } from "../../db/query.js";
import { addDays, startOfMonth, todayInBusinessTz } from "../../kernel/dates.js";
import { api, createEmployee, login, tokenFor } from "../../../test/helpers.js";

const auth = async (role: Parameters<typeof tokenFor>[0] = "accountant") => `Bearer ${await tokenFor(role)}`;
const pay = async (body: Record<string, unknown>, role: Parameters<typeof tokenFor>[0] = "accountant") =>
  api().post("/api/v1/employee-payments").set("Authorization", await auth(role)).send({ mode: "cash", paid_on: "2026-10-01", ...body });

/** September 2026 (30 days): 20 present, 1 half day, 1 leave, 1 absent = 21.5 paid days. */
async function septemberSheet(employeeId: number): Promise<void> {
  const records = Array.from({ length: 23 }, (_, index) => ({
    employee_id: employeeId,
    attendance_date: `2026-09-${String(index + 1).padStart(2, "0")}`,
    status: index < 20 ? "present" : (["half_day", "leave", "absent"] as const)[index - 20],
  }));
  const response = await api().post("/api/v1/attendance/bulk").set("Authorization", await auth("supervisor")).send({ records });
  if (response.status !== 201) throw new Error(`Attendance failed: ${JSON.stringify(response.body)}`);
}

describe("payroll", () => {
  it("works out pending salary from attendance, salary paid and advances", async () => {
    const person = await createEmployee("milker", { withLogin: false });
    await septemberSheet(person.id);
    expect((await pay({ employee_id: person.id, amount: 1000, type: "advance", for_month: "2026-09", paid_on: "2026-09-10" })).status).toBe(201);
    expect((await pay({ employee_id: person.id, amount: 5000, type: "salary", for_month: "2026-09" })).status).toBe(201);
    expect((await pay({ employee_id: person.id, amount: 500, type: "bonus", for_month: "2026-09" })).status).toBe(201);

    const pending = await api().get("/api/v1/employee-payments/pending-salary?month=2026-09").set("Authorization", await auth());
    expect(pending.body.data.days_in_month).toBe(30);
    const row = pending.body.data.employees.find((e: { employee_id: number }) => e.employee_id === person.id);
    expect(row).toMatchObject({ paid_days: 21.5, marked_days: 23, earned: 7166.67, salary_paid: 5000, advances: 1000, pending: 1166.67 });
    expect(pending.body.data.employees.some((e: { role: string }) => e.role === "owner")).toBe(false);

    const month = await api().get("/api/v1/employee-payments/monthly-summary?month=2026-09").set("Authorization", await auth("manager"));
    const mine = month.body.data.employees.find((e: { employee_id: number }) => e.employee_id === person.id);
    expect(mine).toMatchObject({ salary: 5000, advance: 1000, bonus: 500 });
    const data = month.body.data;
    expect(data.total).toBeCloseTo(data.salary + data.advance + data.bonus, 2);
    expect(data.total).toBeCloseTo(data.by_mode.cash + data.by_mode.upi + data.by_mode.bank, 2);
  });

  it("refuses future months, months before joining and future payment dates", async () => {
    const person = await createEmployee("milker", { withLogin: false });
    const nextMonth = addDays(startOfMonth(todayInBusinessTz()), 32).slice(0, 7);
    expect((await pay({ employee_id: person.id, amount: 100, type: "salary", for_month: nextMonth, paid_on: todayInBusinessTz() })).status).toBe(422);
    expect((await pay({ employee_id: person.id, amount: 100, type: "salary", for_month: "2025-12" })).status).toBe(422);
    const future = await pay({ employee_id: person.id, amount: 100, type: "advance", for_month: "2026-10", paid_on: addDays(todayInBusinessTz(), 1) });
    expect(future.status).toBe(422);
    expect(future.body.errors[0].path).toBe("paid_on");
  });

  it("follows the role matrix: managers read, only owner and accountant pay", async () => {
    const person = await createEmployee("milker", { withLogin: false });
    expect((await pay({ employee_id: person.id, amount: 100, type: "advance", for_month: "2026-10" }, "manager")).status).toBe(403);
    expect((await api().get("/api/v1/employee-payments").set("Authorization", await auth("manager"))).status).toBe(200);
    expect((await api().get("/api/v1/employee-payments").set("Authorization", await auth("supervisor"))).status).toBe(403);
  });

  it("corrects a payment with an audit entry and filters by type", async () => {
    const person = await createEmployee("milker", { withLogin: false });
    const id = (await pay({ employee_id: person.id, amount: 700, type: "advance", for_month: "2026-10" })).body.data.id;
    const fixed = await api().patch(`/api/v1/employee-payments/${id}`).set("Authorization", await auth("owner")).send({ amount: 750, mode: "upi" });
    expect(fixed.body.data).toMatchObject({ amount: 750, mode: "upi", for_month: "2026-10" });
    const audit = await queryOne<{ count: number }>("SELECT count(*)::int AS count FROM audit_logs WHERE action = 'payroll.update' AND entity_id = $1", [String(id)]);
    expect(audit?.count).toBe(1);
    const advances = await api().get(`/api/v1/employee-payments/by-type/advance?employee_id=${person.id}`).set("Authorization", await auth());
    expect(advances.body.data.map((p: { id: number }) => p.id)).toEqual([id]);
  });

  it("lets staff see their own pay only", async () => {
    const person = await createEmployee("milker");
    await pay({ employee_id: person.id, amount: 300, type: "advance", for_month: "2026-10" });
    const session = await login(person.email, person.password);
    const own = await api().get(`/api/v1/employee-payments/employee/${person.id}`).set("Authorization", `Bearer ${session.token}`);
    expect(own.body.data).toHaveLength(1);
    expect((await api().get("/api/v1/employee-payments/employee/4").set("Authorization", `Bearer ${session.token}`)).status).toBe(403);
  });
});
