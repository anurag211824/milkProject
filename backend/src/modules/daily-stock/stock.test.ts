import { describe, expect, it } from "vitest";
import { queryOne } from "../../db/query.js";
import { api, createCow, createCustomer, tokenFor } from "../../../test/helpers.js";

const auth = async (role: Parameters<typeof tokenFor>[0] = "supervisor") => `Bearer ${await tokenFor(role)}`;

/** What the milk records and present register entries add up to for one slot, as exact text. */
const recordedOf = (date: string, session: string) =>
  queryOne<{ produced: string; sold: string }>(
    `SELECT
       (SELECT COALESCE(sum(quantity_liters), 0) FROM daily_milk_records WHERE record_date = $1 AND session = $2)::numeric(10,3)::text AS produced,
       (SELECT COALESCE(sum(milk_quantity), 0) FROM daily_entries WHERE entry_date = $1 AND session = $2 AND status = 'present')::numeric(10,3)::text AS sold`,
    [date, session],
  );

/** The stored stock for one slot, as exact text. */
const stockOf = (date: string, session: string) =>
  queryOne<{ id: number; produced: string; sold: string; wasted: string }>(
    "SELECT id, milk_produced::text AS produced, milk_sold::text AS sold, milk_wasted::text AS wasted FROM daily_stock WHERE stock_date = $1 AND session = $2",
    [date, session],
  );

describe("daily stock", () => {
  it("fills produced and sold from the records when they are left out", async () => {
    const response = await api().post("/api/v1/daily-stock").set("Authorization", await auth()).send({ stock_date: "2026-11-27", session: "morning", milk_wasted: 0.5 });
    expect(response.status).toBe(201);
    const produced = await queryOne<{ total: string }>("SELECT sum(quantity_liters)::text AS total FROM daily_milk_records WHERE record_date = '2026-11-27' AND session = 'morning'");
    expect(response.body.data.milk_produced).toBe(Number(produced?.total));
    expect(response.body.data.remaining).toBeCloseTo(response.body.data.milk_produced - response.body.data.milk_sold - 0.5, 3);
    const again = await api().post("/api/v1/daily-stock").set("Authorization", await auth()).send({ stock_date: "2026-11-27", session: "morning" });
    expect(again.status).toBe(409);
  });

  it("reconciles the seeded days with no problems", async () => {
    const response = await api().get("/api/v1/daily-stock/reconciliation?startDate=2026-11-24&endDate=2026-11-25").set("Authorization", await auth("accountant"));
    expect(response.body.data.rows).toHaveLength(4);
    expect(response.body.data.problem_count).toBe(0);
    expect(response.body.data.rows[0]).toMatchObject({ date: "2026-11-24", session: "morning", expected_remaining: 19.5 });
  });

  it("flags differences without overwriting, and fixes them only when asked", async () => {
    const saved = await api().post("/api/v1/daily-stock").set("Authorization", await auth()).send({ stock_date: "2026-11-28", session: "evening", milk_produced: 1, milk_sold: 3 });
    const check = await api().get("/api/v1/daily-stock/reconciliation?startDate=2026-11-28&endDate=2026-11-28").set("Authorization", await auth());
    const row = check.body.data.rows.find((r: { session: string }) => r.session === "evening");
    expect(row.issues).toEqual(expect.arrayContaining(["produced_differs", "negative_remaining"]));
    expect(row.stored.produced).toBe(1);
    const fixed = await api().patch(`/api/v1/daily-stock/${saved.body.data.id}`).set("Authorization", await auth()).send({ use_recorded_figures: true });
    expect(fixed.body.data.milk_produced).toBe(row.recorded.produced);
    const after = await api().get("/api/v1/daily-stock/reconciliation?startDate=2026-11-28&endDate=2026-11-28").set("Authorization", await auth());
    expect(after.body.data.rows.find((r: { session: string }) => r.session === "evening").issues).toEqual([]);
  });

  it("shows a day, a month and a session list; accountants read but cannot write", async () => {
    const day = await api().get("/api/v1/daily-stock/daily-summary?date=2026-11-24").set("Authorization", await auth("accountant"));
    expect(day.body.data.morning.stock).toMatchObject({ milk_produced: 24.5, milk_sold: 4.5, remaining: 19.5 });
    expect(day.body.data.morning.recorded).toEqual({ produced: 24.5, sold: 4.5 });
    const month = await api().get("/api/v1/daily-stock/monthly-summary?month=2026-11").set("Authorization", await auth("accountant"));
    expect(month.body.data.days.length).toBeGreaterThanOrEqual(2);
    const evening = await api().get("/api/v1/daily-stock/session/evening").set("Authorization", await auth("accountant"));
    expect(evening.body.data.every((s: { session: string }) => s.session === "evening")).toBe(true);
    expect((await api().post("/api/v1/daily-stock").set("Authorization", await auth("accountant")).send({ stock_date: "2026-11-26", session: "morning" })).status).toBe(403);
  });

  it("fills itself in as milking and the register are saved, and keeps the wasted milk", async () => {
    const day = "2026-10-14";
    expect(await stockOf(day, "evening")).toBeUndefined();
    const seeded = Number((await recordedOf(day, "evening"))?.produced);
    const [a, b] = [await createCow(), await createCow()];
    const milked = await api().post("/api/v1/milk-records/bulk").set("Authorization", await auth()).send({ records: [
      { cow_id: a, record_date: day, session: "evening", quantity_liters: 8 },
      { cow_id: b, record_date: day, session: "evening", quantity_liters: 6.5 },
    ] });
    expect(milked.status).toBe(201);
    const first = await stockOf(day, "evening");
    expect(first).toMatchObject({ ...(await recordedOf(day, "evening")), wasted: "0.000" });
    expect(Number(first?.produced)).toBeCloseTo(seeded + 14.5, 3);

    await api().patch(`/api/v1/daily-stock/${first?.id}`).set("Authorization", await auth()).send({ milk_wasted: 0.5 });
    const customer = await createCustomer({ evening_qty: 2 });
    const entry = await api().post("/api/v1/daily-entries").set("Authorization", await auth()).send({ customer_id: customer.id, entry_date: day, session: "evening" });
    expect(entry.status).toBe(201);
    const withSale = await stockOf(day, "evening");
    expect(withSale).toMatchObject({ ...(await recordedOf(day, "evening")), wasted: "0.500" });
    expect(Number(withSale?.sold) - Number(first?.sold)).toBeCloseTo(2, 3);

    // Corrections and deletions follow too; the wasted milk someone typed is never touched.
    await api().patch(`/api/v1/milk-records/${milked.body.data[0].id}`).set("Authorization", await auth()).send({ quantity_liters: 9 });
    await api().post(`/api/v1/daily-entries/${entry.body.data.id}/mark-absent`).set("Authorization", await auth());
    await api().delete(`/api/v1/milk-records/${milked.body.data[1].id}`).set("Authorization", await auth());
    const last = await stockOf(day, "evening");
    expect(last).toMatchObject({ id: first?.id, ...(await recordedOf(day, "evening")), wasted: "0.500" });
    expect(Number(last?.produced)).toBeCloseTo(seeded + 9, 3);
    expect(last?.sold).toBe(first?.sold);
  });

  it("counts every cow when several people save the same session at once", async () => {
    const day = "2026-10-15";
    const seeded = Number((await recordedOf(day, "morning"))?.produced);
    const cows = await Promise.all([createCow(), createCow(), createCow()]);
    const saves = await Promise.all(cows.map(async (cow) =>
      api().post("/api/v1/milk-records").set("Authorization", await auth()).send({ cow_id: cow, record_date: day, session: "morning", quantity_liters: 5 })));
    expect(saves.map((r) => r.status)).toEqual([201, 201, 201]);
    const stock = await stockOf(day, "morning");
    expect(stock).toMatchObject({ ...(await recordedOf(day, "morning")) });
    expect(Number(stock?.produced)).toBeCloseTo(seeded + 15, 3);
  });
});
