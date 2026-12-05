import { describe, expect, it } from "vitest";
import { pool } from "../../db/pool.js";
import { query, queryOne } from "../../db/query.js";
import { api, createBillableCustomer, generateBill, tokenFor } from "../../../test/helpers.js";
import { calculateBill, type BillableEntry } from "./billCalculator.js";

const auth = async (role: Parameters<typeof tokenFor>[0] = "owner") => `Bearer ${await tokenFor(role)}`;

describe("bill calculator (pure)", () => {
  const entry = (id: number, date: string, overrides: Partial<BillableEntry> = {}): BillableEntry => ({
    id, entry_date: date, status: "present", milk_quantity: "1.255", amount: "81.58", fulfillment_mode: "home_delivery", delivered: true, ...overrides,
  });

  it("charges delivery once per delivered day, ignores absent rows in totals but attaches them, and stays exact", () => {
    const result = calculateBill({
      entries: [
        entry(1, "2026-10-01"),
        entry(2, "2026-10-01", { amount: "40.10", milk_quantity: "0.617" }),
        entry(3, "2026-10-02", { status: "absent", milk_quantity: "0", amount: "0" }),
        entry(4, "2026-10-03", { delivered: false }),
        entry(5, "2026-10-04", { fulfillment_mode: "pickup", delivered: false }),
      ],
      deliveryChargeOn: (date) => (date === "2026-10-01" ? "5.00" : "7.50"),
      previousBalance: "0.10",
      endDate: "2026-10-04",
      dueDays: 7,
    });
    expect(result.entryIds).toEqual([1, 2, 3, 4, 5]);
    expect(result.presentEntries).toBe(4);
    expect(result.absentEntries).toBe(1);
    expect(result.totalMilk.toString()).toBe("4.382");
    expect(result.milkCharge.toString()).toBe("284.84");
    expect(result.deliveryDays).toEqual(["2026-10-01"]);
    expect(result.totalCharge.toString()).toBe("289.94");
    expect(result.dueDate).toBe("2026-10-11");
  });
});

describe("bills", () => {
  it("previews the next period, then generates a bill that carries the previous balance and supersedes the old bill", async () => {
    const customer = await createBillableCustomer(["2026-10-01", "2026-10-02", "2026-10-04"]);
    const firstId = await generateBill(customer.id, "2026-10-01", "2026-10-02");
    const first = (await api().get(`/api/v1/bills/${firstId}`).set("Authorization", await auth())).body.data;
    expect(first).toMatchObject({ total_milk: 4, milk_charge: 200, delivery_charge: 10, previous_balance: 0, total_charge: 210, due_date: "2026-10-09" });
    await api().post("/api/v1/payments").set("Authorization", await auth()).send({ customer_id: customer.id, bill_id: firstId, amount: 60, mode: "cash" });

    const preview = await api().post("/api/v1/bills/preview").set("Authorization", await auth()).send({ customer_id: customer.id, end_date: "2026-10-05" });
    expect(preview.status).toBe(200);
    expect(preview.body.data).toMatchObject({
      start_date: "2026-10-03", total_milk: 2, milk_charge: 100, delivery_days: 1, delivery_charge: 5,
      previous_balance: 150, previous_bill_number: first.bill_number, total_charge: 255, present_entries: 1,
    });
    expect(preview.body.data.warnings[0].kind).toBe("missing_entries");

    const generated = await api().post("/api/v1/bills/generate").set("Authorization", await auth()).send({ customer_id: customer.id, start_date: "2026-10-03", end_date: "2026-10-05" });
    expect(generated.status).toBe(201);
    expect(generated.body.data).toMatchObject({ total_charge: 255, bill_status: "unpaid", is_superseded: false });
    expect(generated.body.data.bill_number).toMatch(/^MILK-\d{4}-\d{2}-\d{3}$/);
    expect((await api().get(`/api/v1/bills/${firstId}`).set("Authorization", await auth())).body.data).toMatchObject({ is_superseded: true });
    const entries = await api().get(`/api/v1/bills/${generated.body.data.id}/entries`).set("Authorization", await auth());
    expect(entries.body.data).toHaveLength(1);
  });

  it("blocks a duplicate or overlapping bill for the same customer (409)", async () => {
    const customer = await createBillableCustomer(["2026-10-01", "2026-10-02"]);
    await generateBill(customer.id, "2026-10-01", "2026-10-02");
    const again = await api().post("/api/v1/bills/generate").set("Authorization", await auth()).send({ customer_id: customer.id, start_date: "2026-10-01", end_date: "2026-10-02" });
    expect(again.status).toBe(409);
    const overlap = await api().post("/api/v1/bills/generate").set("Authorization", await auth()).send({ customer_id: customer.id, start_date: "2026-10-02", end_date: "2026-10-05" });
    expect(overlap.status).toBe(409);
  });

  it("rolls back the whole bill when linking an entry fails", async () => {
    const customer = await createBillableCustomer(["2026-10-01", "2026-10-02"]);
    await pool.query(`CREATE OR REPLACE FUNCTION test_fail_link() RETURNS trigger AS $$
      BEGIN IF NEW.bill_id IS NOT NULL AND NEW.entry_date = '2026-10-02' THEN RAISE EXCEPTION 'link failed'; END IF; RETURN NEW; END $$ LANGUAGE plpgsql`);
    await pool.query(`CREATE TRIGGER test_fail_link BEFORE UPDATE ON daily_entries FOR EACH ROW WHEN (NEW.customer_id = ${customer.id}) EXECUTE FUNCTION test_fail_link()`);
    try {
      const response = await api().post("/api/v1/bills/generate").set("Authorization", await auth()).send({ customer_id: customer.id, start_date: "2026-10-01", end_date: "2026-10-02" });
      expect(response.status).toBe(500);
      expect(await queryOne("SELECT id FROM bills WHERE customer_id = $1", [customer.id])).toBeUndefined();
      const linked = await query<{ bill_id: number | null }>("SELECT bill_id FROM daily_entries WHERE customer_id = $1", [customer.id]);
      expect(linked.every((row) => row.bill_id === null)).toBe(true);
    } finally {
      await pool.query(`DROP TRIGGER test_fail_link ON daily_entries`);
      await pool.query("DROP FUNCTION test_fail_link()");
    }
  });

  it("refuses a period with no milk (422) and future dates (422)", async () => {
    const customer = await createBillableCustomer(["2026-10-01"]);
    const empty = await api().post("/api/v1/bills/generate").set("Authorization", await auth()).send({ customer_id: customer.id, start_date: "2026-09-01", end_date: "2026-09-30" });
    expect(empty.status).toBe(422);
    const future = await api().post("/api/v1/bills/preview").set("Authorization", await auth()).send({ customer_id: customer.id, start_date: "2026-10-01", end_date: "2099-01-01" });
    expect(future.status).toBe(422);
  });

  it("applies advances to the next bill, and cancelling turns them back into advances", async () => {
    const generated = await api().post("/api/v1/bills/generate").set("Authorization", await auth()).send({ customer_id: 3, start_date: "2026-11-20", end_date: "2026-11-25" });
    expect(generated.body.data).toMatchObject({ milk_charge: 558, delivery_charge: 30, total_charge: 588, amount_paid: 500, bill_status: "partial", outstanding: 88 });
    const billId: number = generated.body.data.id;
    expect((await api().post(`/api/v1/bills/${billId}/cancel`).set("Authorization", await auth("accountant")).send({ reason: "Wrong" })).status).toBe(403);
    const cancelled = await api().post(`/api/v1/bills/${billId}/cancel`).set("Authorization", await auth("manager")).send({ reason: "Wrong period" });
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.data.bill_status).toBe("cancelled");
    expect(await queryOne("SELECT bill_id, auto_applied FROM payments WHERE id = 3")).toEqual({ bill_id: null, auto_applied: false });
    expect(await queryOne<{ count: number }>("SELECT count(*)::int AS count FROM daily_entries WHERE bill_id = $1", [billId])).toEqual({ count: 0 });
    expect(await queryOne("SELECT kind, reason FROM bill_adjustments WHERE bill_id = $1", [billId])).toEqual({ kind: "cancellation", reason: "Wrong period" });
  });

  it("will not cancel a bill with payments, or one carried into a later bill", async () => {
    const paid = await api().post("/api/v1/bills/2/cancel").set("Authorization", await auth()).send({ reason: "test" });
    expect(paid.status).toBe(409);
    const customer = await createBillableCustomer(["2026-10-01", "2026-10-05"]);
    const first = await generateBill(customer.id, "2026-10-01", "2026-10-02");
    await generateBill(customer.id, "2026-10-03", "2026-10-06");
    const carried = await api().post(`/api/v1/bills/${first}/cancel`).set("Authorization", await auth()).send({ reason: "test" });
    expect(carried.status).toBe(409);
  });

  it("serves the bill as a PDF and as JSON, and lists outstanding bills", async () => {
    const pdf = await api().get("/api/v1/bills/2/receipt").set("Authorization", await auth("accountant")).buffer(true);
    expect(pdf.status).toBe(200);
    expect(pdf.headers["content-type"]).toBe("application/pdf");
    expect(String(pdf.body).slice(0, 4)).toBe("%PDF");
    const json = await api().get("/api/v1/bills/2/receipt?format=json").set("Authorization", await auth("accountant"));
    expect(json.body.data.days).toHaveLength(3);
    const outstanding = await api().get("/api/v1/bills/outstanding?limit=100").set("Authorization", await auth("accountant"));
    expect(outstanding.body.data.every((b: { is_superseded: boolean; outstanding: number }) => !b.is_superseded && b.outstanding > 0)).toBe(true);
    const summary = await api().get("/api/v1/bills/summary").set("Authorization", await auth("accountant"));
    expect(summary.status).toBe(200);
  });
});
