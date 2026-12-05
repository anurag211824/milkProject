import { describe, expect, it } from "vitest";
import { api, createBillableCustomer, generateBill, tokenFor } from "../../../test/helpers.js";

const auth = async (role: Parameters<typeof tokenFor>[0] = "accountant") => `Bearer ${await tokenFor(role)}`;
const pay = async (body: object, role: Parameters<typeof tokenFor>[0] = "accountant") =>
  api().post("/api/v1/payments").set("Authorization", await auth(role)).send(body);

describe("payments", () => {
  it("updates amount paid and status for part and full payments, and refuses overpayment", async () => {
    const customer = await createBillableCustomer(["2026-10-10", "2026-10-11"]);
    const billId = await generateBill(customer.id, "2026-10-10", "2026-10-11");
    const bill = async () => (await api().get(`/api/v1/bills/${billId}`).set("Authorization", await auth())).body.data;
    expect((await bill()).total_charge).toBe(210);

    expect((await pay({ customer_id: customer.id, bill_id: billId, amount: 100.55, mode: "upi" })).status).toBe(201);
    expect(await bill()).toMatchObject({ amount_paid: 100.55, outstanding: 109.45, bill_status: "partial" });

    const over = await pay({ customer_id: customer.id, bill_id: billId, amount: 109.46, mode: "cash" });
    expect(over.status).toBe(422);
    expect(over.body.errors[0].path).toBe("amount");

    expect((await pay({ customer_id: customer.id, bill_id: billId, amount: 109.45, mode: "cash" })).status).toBe(201);
    expect(await bill()).toMatchObject({ amount_paid: 210, outstanding: 0, bill_status: "paid" });
  });

  it("rejects paying a bill that was carried into a newer bill (409) or another customer's bill (422)", async () => {
    const customer = await createBillableCustomer(["2026-10-01", "2026-10-05"]);
    const first = await generateBill(customer.id, "2026-10-01", "2026-10-02");
    await generateBill(customer.id, "2026-10-03", "2026-10-06");
    expect((await pay({ customer_id: customer.id, bill_id: first, amount: 10, mode: "cash" })).status).toBe(409);
    expect((await pay({ customer_id: 2, bill_id: first, amount: 10, mode: "cash" })).status).toBe(422);
  });

  it("reverses a payment once, recomputes the bill, and keeps the record", async () => {
    const customer = await createBillableCustomer(["2026-10-12"]);
    const billId = await generateBill(customer.id, "2026-10-12", "2026-10-12");
    const payment = await pay({ customer_id: customer.id, bill_id: billId, amount: 50, mode: "cash" });
    const id: number = payment.body.data.id;
    expect((await api().post(`/api/v1/payments/${id}/reverse`).set("Authorization", await auth("supervisor")).send({ reason: "x" })).status).toBe(403);
    const reversed = await api().post(`/api/v1/payments/${id}/reverse`).set("Authorization", await auth()).send({ reason: "Entered twice" });
    expect(reversed.body.data.is_reversed).toBe(true);
    expect((await api().get(`/api/v1/bills/${billId}`).set("Authorization", await auth())).body.data).toMatchObject({ amount_paid: 0, bill_status: "unpaid" });
    expect((await api().post(`/api/v1/payments/${id}/reverse`).set("Authorization", await auth()).send({ reason: "again" })).status).toBe(409);
    expect((await api().get(`/api/v1/payments/${id}`).set("Authorization", await auth())).status).toBe(200);
  });

  it("records advances without a bill and lists them as unallocated", async () => {
    const customer = await createBillableCustomer(["2026-10-01"]);
    const advance = await pay({ customer_id: customer.id, amount: 300, mode: "bank", note: "Advance" });
    expect(advance.body.data).toMatchObject({ bill_id: null, amount: 300 });
    const list = await api().get("/api/v1/payments/unallocated?limit=100").set("Authorization", await auth());
    expect(list.body.data.some((p: { id: number }) => p.id === advance.body.data.id)).toBe(true);
  });

  it("lets a delivery boy record money as himself and see only his own collections", async () => {
    const customer = await createBillableCustomer(["2026-10-01"]);
    const mine = await pay({ customer_id: customer.id, amount: 120, mode: "cash" }, "delivery_boy");
    expect(mine.body.data).toMatchObject({ received_by: 4, received_by_name: "Ravi Kumar" });
    expect((await pay({ customer_id: customer.id, amount: 1, mode: "cash", received_by: 3 }, "delivery_boy")).status).toBe(403);
    const list = await api().get("/api/v1/payments?limit=100").set("Authorization", await auth("delivery_boy"));
    expect(list.body.data.every((p: { received_by: number }) => p.received_by === 4)).toBe(true);
    expect((await api().get("/api/v1/payments/daily-report").set("Authorization", await auth("delivery_boy"))).status).toBe(403);
  });

  it("reports collections by mode with exact decimals", async () => {
    const customer = await createBillableCustomer(["2026-10-01"]);
    await pay({ customer_id: customer.id, amount: 0.1, mode: "cash", paid_on: "2026-10-20" });
    await pay({ customer_id: customer.id, amount: 0.2, mode: "cash", paid_on: "2026-10-20" });
    const report = await api().get("/api/v1/payments/daily-report?date=2026-10-20").set("Authorization", await auth());
    expect(report.body.data.totals.cash).toBe(0.3);
    const month = await api().get("/api/v1/payments/monthly-report?month=2026-10").set("Authorization", await auth());
    expect(month.body.data.days.find((d: { date: string }) => d.date === "2026-10-20").cash).toBe(0.3);
    const summary = await api().get("/api/v1/payments/summary?startDate=2026-10-01&endDate=2026-10-31").set("Authorization", await auth());
    expect(summary.body.data.totals.total).toBeGreaterThanOrEqual(0.3);
  });
});
