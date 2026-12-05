import { describe, expect, it } from "vitest";
import { todayInBusinessTz } from "../../kernel/dates.js";
import { api, createCustomer, tokenFor } from "../../../test/helpers.js";

const auth = async () => `Bearer ${await tokenFor("owner")}`;
const basePlan = { morning_qty: 1, evening_qty: 0, price_agreed: 60, is_home_delivery: false, model: "monthly" };

describe("customer plans", () => {
  it("rejects a second plan that overlaps the running one (409)", async () => {
    const customer = await createCustomer();
    const response = await api()
      .post("/api/v1/customer-plans")
      .set("Authorization", await auth())
      .send({ ...basePlan, customer_id: customer.id, start_date: "2026-06-01" });
    expect(response.status).toBe(409);
  });

  it("changes a plan from a date: the old plan ends the day before, history stays", async () => {
    const customer = await createCustomer();
    const response = await api()
      .post("/api/v1/customer-plans")
      .set("Authorization", await auth())
      .send({ ...basePlan, price_agreed: 64, customer_id: customer.id, start_date: "2026-11-15", close_previous: true });
    expect(response.status).toBe(201);
    const history = await api().get(`/api/v1/customers/${customer.id}/plans`).set("Authorization", await auth());
    expect(history.body.data.map((p: { start_date: string; end_date: string | null }) => [p.start_date, p.end_date])).toEqual([
      ["2026-11-15", null],
      ["2026-01-01", "2026-11-14"],
    ]);
    const active = await api().get(`/api/v1/customers/${customer.id}/active-plan`).set("Authorization", await auth());
    expect(active.body.data.price_agreed).toBe(64);
  });

  it("lets you edit a plan with no entries, but not one that has entries (history is kept)", async () => {
    const customer = await createCustomer();
    const history = await api().get(`/api/v1/customers/${customer.id}/plans`).set("Authorization", await auth());
    const planId: number = history.body.data[0].id;
    const edit = await api().patch(`/api/v1/customer-plans/${planId}`).set("Authorization", await auth()).send({ morning_qty: 2 });
    expect(edit.status).toBe(200);
    expect(edit.body.data.morning_qty).toBe(2);

    await api().post("/api/v1/daily-entries").set("Authorization", await auth()).send({ customer_id: customer.id, entry_date: "2026-11-20", session: "morning" });
    const blocked = await api().patch(`/api/v1/customer-plans/${planId}`).set("Authorization", await auth()).send({ price_agreed: 70 });
    expect(blocked.status).toBe(409);
  });

  it("closes a plan only where no later entries would be left without a plan", async () => {
    const customer = await createCustomer();
    const history = await api().get(`/api/v1/customers/${customer.id}/plans`).set("Authorization", await auth());
    const planId: number = history.body.data[0].id;
    await api().post("/api/v1/daily-entries").set("Authorization", await auth()).send({ customer_id: customer.id, entry_date: "2026-11-20", session: "morning" });
    const early = await api().patch(`/api/v1/customer-plans/${planId}/close`).set("Authorization", await auth()).send({ end_date: "2026-11-10" });
    expect(early.status).toBe(409);
    const ok = await api().patch(`/api/v1/customer-plans/${planId}/close`).set("Authorization", await auth()).send({});
    expect(ok.status).toBe(200);
    expect(ok.body.data.end_date).toBe(todayInBusinessTz());
  });

  it("serves /customer-plans/active before /customer-plans/:id and validates plan rules", async () => {
    const active = await api().get("/api/v1/customer-plans/active?limit=100").set("Authorization", await auth());
    expect(active.status).toBe(200);
    expect(active.body.data.every((p: { is_active_today: boolean }) => p.is_active_today)).toBe(true);
    const customer = await createCustomer();
    const pickupCharge = await api()
      .post("/api/v1/customer-plans")
      .set("Authorization", await auth())
      .send({ ...basePlan, customer_id: customer.id, start_date: "2027-01-01", delivery_charge_per_day: 5 });
    expect(pickupCharge.status).toBe(422);
    expect(pickupCharge.body.errors[0].path).toBe("delivery_charge_per_day");
  });
});
