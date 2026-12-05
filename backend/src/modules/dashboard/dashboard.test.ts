import { describe, expect, it } from "vitest";
import { queryOne } from "../../db/query.js";
import { addDays, todayInBusinessTz } from "../../kernel/dates.js";
import { api, tokenFor } from "../../../test/helpers.js";

const auth = async (role: Parameters<typeof tokenFor>[0] = "owner") => `Bearer ${await tokenFor(role)}`;

describe("dashboard", () => {
  it("gives the owner everything, including money", async () => {
    const response = await api().get("/api/v1/dashboard/summary").set("Authorization", await auth());
    expect(response.status).toBe(200);
    const data = response.body.data;
    expect(data.date).toBe(todayInBusinessTz());
    expect(typeof data.month.sales).toBe("number");
    expect(data.month.profit).toBeCloseTo(data.month.sales - data.month.expenses - data.month.staff_paid, 2);
    expect(data.outstanding.total).toBeGreaterThanOrEqual(data.outstanding.overdue);
    expect(data.cows.in_herd).toBe(data.cows.active + data.cows.dry);
    expect(data.staff.working).toBe(data.staff.by_role.reduce((n: number, r: { count: number }) => n + r.count, 0));
  });

  it("hides money from supervisors and keeps the dashboard from staff without it", async () => {
    const response = await api().get("/api/v1/dashboard/summary").set("Authorization", await auth("supervisor"));
    expect(response.body.data.month).toMatchObject({ sales: null, collected: null, expenses: null, profit: null });
    expect(response.body.data.outstanding).toBeNull();
    expect(response.body.data.today.alerts.some((a: { kind: string }) => a.kind === "bills")).toBe(false);
    expect((await api().get("/api/v1/dashboard/sales").set("Authorization", await auth("supervisor"))).status).toBe(403);
    expect((await api().get("/api/v1/dashboard/today").set("Authorization", await auth("milker"))).status).toBe(403);
    expect((await api().get("/api/v1/dashboard/collections").set("Authorization", await auth("accountant"))).status).toBe(200);
  });

  it("lists today's work with alerts that link into the app", async () => {
    const response = await api().get("/api/v1/dashboard/today").set("Authorization", await auth());
    const data = response.body.data;
    expect(data.milk_produced.total).toBeCloseTo(data.milk_produced.morning + data.milk_produced.evening, 3);
    const counts = data.attendance;
    expect(counts.present + counts.half_day + counts.leave + counts.absent + counts.not_marked).toBeGreaterThan(0);
    for (const alert of data.alerts) expect(alert.link.startsWith("/")).toBe(true);
  });

  it("charts every day of the last 30 with totals that match the records", async () => {
    const response = await api().get("/api/v1/dashboard/milk-production?startDate=2026-11-01&endDate=2026-11-29").set("Authorization", await auth("supervisor"));
    const data = response.body.data;
    expect(data.days).toHaveLength(29);
    const db = await queryOne<{ total: string }>("SELECT COALESCE(sum(quantity_liters), 0)::text AS total FROM daily_milk_records WHERE record_date BETWEEN '2026-11-01' AND '2026-11-29'");
    expect(data.total).toBeCloseTo(Number(db?.total), 3);
    const defaults = await api().get("/api/v1/dashboard/milk-sales").set("Authorization", await auth());
    expect(defaults.body.data.days).toHaveLength(30);
    expect(defaults.body.data.end_date).toBe(todayInBusinessTz());
  });

  it("adds up money received and money owed", async () => {
    const collections = await api().get("/api/v1/dashboard/collections?startDate=2026-11-01&endDate=2026-11-30").set("Authorization", await auth());
    const db = await queryOne<{ total: string }>("SELECT COALESCE(sum(amount), 0)::text AS total FROM effective_payments WHERE paid_on BETWEEN '2026-11-01' AND '2026-11-30'");
    expect(collections.body.data.totals.total).toBeCloseTo(Number(db?.total), 2);

    const owed = await api().get("/api/v1/dashboard/outstanding").set("Authorization", await auth("accountant"));
    const ageing = owed.body.data.ageing;
    expect(ageing.not_due + ageing.days_1_30 + ageing.days_31_60 + ageing.over_60).toBeCloseTo(owed.body.data.total, 2);
  });

  it("refuses back-to-front and over-long ranges", async () => {
    const today = todayInBusinessTz();
    expect((await api().get(`/api/v1/dashboard/sales?startDate=${today}&endDate=${addDays(today, -1)}`).set("Authorization", await auth())).status).toBe(422);
    expect((await api().get(`/api/v1/dashboard/sales?startDate=${addDays(today, -400)}&endDate=${today}`).set("Authorization", await auth())).status).toBe(422);
  });

  it("summarises the herd and the staff", async () => {
    const cows = await api().get("/api/v1/dashboard/cow-summary").set("Authorization", await auth("supervisor"));
    expect(cows.body.data.top_cows.length).toBeLessThanOrEqual(5);
    const staff = await api().get("/api/v1/dashboard/employee-summary").set("Authorization", await auth("supervisor"));
    expect(staff.body.data.not_marked_today.length).toBe(staff.body.data.today.not_marked);
  });
});
