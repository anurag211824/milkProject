import { describe, expect, it } from "vitest";
import { api, createCustomer, tokenFor } from "../../../test/helpers.js";

const auth = async (role: Parameters<typeof tokenFor>[0]) => `Bearer ${await tokenFor(role)}`;

describe("customers", () => {
  it("creates a customer with a first plan, normalising the WhatsApp number", async () => {
    const response = await api()
      .post("/api/v1/customers")
      .set("Authorization", await auth("manager"))
      .send({
        name: "  Meena Kumari ",
        whatsapp_no: "+91 70000-12345",
        address: "3 Lake View",
        plan: { morning_qty: 1.5, evening_qty: 0.5, price_agreed: 62, is_home_delivery: true, delivery_charge_per_day: 5, model: "monthly", start_date: "2026-11-01" },
      });
    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({ name: "Meena Kumari", whatsapp_no: "7000012345", is_active: true });
    expect(response.body.data.active_plan).toMatchObject({ morning_qty: 1.5, evening_qty: 0.5, price_agreed: 62, default_price: 62 });
  });

  it("blocks a WhatsApp number that another customer already uses (409)", async () => {
    const response = await api()
      .post("/api/v1/customers")
      .set("Authorization", await auth("owner"))
      .send({ name: "Copy", whatsapp_no: "9876543210", address: "x" });
    expect(response.status).toBe(409);
    expect(response.body.message).toContain("Rahul Sharma");
  });

  it("lists with search and today's plan, and filters by delivery type", async () => {
    const response = await api().get("/api/v1/customers?search=rahul").set("Authorization", await auth("accountant"));
    expect(response.status).toBe(200);
    expect(response.body.data[0]).toMatchObject({ id: 1, name: "Rahul Sharma" });
    expect(response.body.data[0].active_plan).toMatchObject({ is_home_delivery: true, price_agreed: 65 });
    const pickup = await api().get("/api/v1/customers?delivery=pickup&limit=100").set("Authorization", await auth("owner"));
    const ids = (pickup.body.data as { id: number }[]).map((c) => c.id);
    expect(ids).toContain(2);
    expect(ids).not.toContain(1);
  });

  it("updates details and keeps inactive customers (deactivate, not delete)", async () => {
    const customer = await createCustomer();
    const token = await auth("owner");
    const edit = await api().patch(`/api/v1/customers/${customer.id}`).set("Authorization", token).send({ address: "New address" });
    expect(edit.body.data.address).toBe("New address");
    const off = await api().patch(`/api/v1/customers/${customer.id}/status`).set("Authorization", token).send({ is_active: false });
    expect(off.body.data.is_active).toBe(false);
    const still = await api().get(`/api/v1/customers/${customer.id}`).set("Authorization", token);
    expect(still.status).toBe(200);
  });

  it("enforces the role matrix: accountants read only, vets and milkers have no access", async () => {
    const write = await api().post("/api/v1/customers").set("Authorization", await auth("accountant")).send({ name: "X", whatsapp_no: "9000000002", address: "y" });
    expect(write.status).toBe(403);
    expect((await api().get("/api/v1/customers").set("Authorization", await auth("vet"))).status).toBe(403);
    expect((await api().get("/api/v1/customers").set("Authorization", await auth("milker"))).status).toBe(403);
  });

  it("returns 404 for an unknown customer and 400 for a non-numeric id", async () => {
    const token = await auth("owner");
    expect((await api().get("/api/v1/customers/99999").set("Authorization", token)).status).toBe(404);
    expect((await api().get("/api/v1/customers/abc").set("Authorization", token)).status).toBe(400);
  });

  it("builds the ledger: opening carry-forward, bill charges, payments and running balance", async () => {
    const response = await api().get("/api/v1/customers/1/ledger").set("Authorization", await auth("accountant"));
    expect(response.status).toBe(200);
    const { rows, closing_balance, unbilled } = response.body.data;
    expect(rows.map((r: { kind: string }) => r.kind)).toEqual(["opening", "bill", "payment"]);
    expect(rows[0]).toMatchObject({ debit: 50, balance: 50 });
    expect(rows[1]).toMatchObject({ debit: 405, balance: 455, reference: "MILK-2026-11-001" });
    expect(rows[2]).toMatchObject({ credit: 200, balance: 255 });
    expect(closing_balance).toBe(255);
    expect(unbilled.amount).toBeGreaterThanOrEqual(260);
  });

  it("lists a customer's bills (with computed flags) and payments", async () => {
    const token = await auth("owner");
    const bills = await api().get("/api/v1/customers/1/bills").set("Authorization", token);
    expect(bills.body.data[0]).toMatchObject({ bill_number: "MILK-2026-11-001", outstanding: 255, bill_status: "partial", is_superseded: false });
    const payments = await api().get("/api/v1/customers/1/payments").set("Authorization", token);
    expect(payments.body.data[0]).toMatchObject({ amount: 200, mode: "upi", bill_number: "MILK-2026-11-001", is_reversed: false });
  });
});
