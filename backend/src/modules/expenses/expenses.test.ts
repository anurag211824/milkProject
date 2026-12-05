import { describe, expect, it } from "vitest";
import { queryOne } from "../../db/query.js";
import { addDays, todayInBusinessTz } from "../../kernel/dates.js";
import { api, createCow, tokenFor } from "../../../test/helpers.js";

const auth = async (role: Parameters<typeof tokenFor>[0] = "accountant") => `Bearer ${await tokenFor(role)}`;
const add = async (body: Record<string, unknown>) =>
  api().post("/api/v1/expenses").set("Authorization", await auth()).send({ expense_date: "2026-11-20", category: "feed", amount: 250, mode: "cash", ...body });

describe("expenses", () => {
  it("records an expense against a cow, with the person who entered it", async () => {
    const cowId = await createCow();
    const response = await add({ category: "medicine", amount: 640.5, cow_id: cowId, note: "Deworming" });
    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({ category: "medicine", amount: 640.5, cow_id: cowId, recorded_by: 3, recorded_by_name: "Pooja Verma" });
  });

  it("sends staff pay to Payroll and refuses future dates and unknown cows", async () => {
    const salary = await add({ category: "other", note: "Ravi salary for October" });
    expect(salary.status).toBe(422);
    expect(salary.body.message).toMatch(/Payroll/);
    expect((await add({ expense_date: addDays(todayInBusinessTz(), 1) })).status).toBe(422);
    expect((await add({ cow_id: 999999 })).status).toBe(422);
  });

  it("corrects and deletes with an audit trail", async () => {
    const id = (await add({ category: "transport", amount: 120 })).body.data.id;
    const fixed = await api().patch(`/api/v1/expenses/${id}`).set("Authorization", await auth()).send({ amount: 150, note: null });
    expect(fixed.body.data).toMatchObject({ amount: 150, note: null });
    expect((await api().delete(`/api/v1/expenses/${id}`).set("Authorization", await auth("owner"))).status).toBe(204);
    expect((await api().get(`/api/v1/expenses/${id}`).set("Authorization", await auth())).status).toBe(404);
    const audit = await queryOne<{ count: number }>("SELECT count(*)::int AS count FROM audit_logs WHERE entity = 'expenses' AND entity_id = $1", [String(id)]);
    expect(audit?.count).toBe(3);
  });

  it("is for owner, manager and accountant only", async () => {
    expect((await api().get("/api/v1/expenses").set("Authorization", await auth("supervisor"))).status).toBe(403);
    expect((await api().get("/api/v1/expenses").set("Authorization", await auth("manager"))).status).toBe(200);
  });

  it("summarises by category, month and day with exact totals", async () => {
    await add({ expense_date: "2026-11-21", category: "electricity", amount: 999 });
    const range = "startDate=2026-11-01&endDate=2026-11-30";
    const categories = await api().get(`/api/v1/expenses/category-summary?${range}`).set("Authorization", await auth());
    const db = await queryOne<{ total: string }>("SELECT COALESCE(sum(amount), 0)::text AS total FROM expenses WHERE expense_date BETWEEN '2026-11-01' AND '2026-11-30'");
    expect(categories.body.data.total).toBeCloseTo(Number(db?.total), 2);
    expect(categories.body.data.basis).toMatch(/Payroll/);

    const month = await api().get("/api/v1/expenses/monthly-summary?month=2026-11").set("Authorization", await auth());
    expect(month.body.data.total).toBeCloseTo(Number(db?.total), 2);
    expect(month.body.data.days).toHaveLength(30);
    const daySum = month.body.data.days.reduce((t: number, d: { amount: number }) => t + d.amount, 0);
    expect(daySum).toBeCloseTo(Number(db?.total), 2);

    const daily = await api().get("/api/v1/expenses/daily-summary").set("Authorization", await auth());
    expect(daily.body.data.days).toHaveLength(30);
    expect(daily.body.data.end_date).toBe(todayInBusinessTz());
  });
});
