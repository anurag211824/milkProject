import { describe, expect, it } from "vitest";
import { todayInBusinessTz } from "../../kernel/dates.js";
import { api, createCustomer, createEmployee, login, tokenFor } from "../../../test/helpers.js";

const bearer = (token: string) => `Bearer ${token}`;

async function todayEntry(homeDelivery: boolean): Promise<number> {
  const customer = await createCustomer({ is_home_delivery: homeDelivery, delivery_charge_per_day: homeDelivery ? 5 : 0 });
  const response = await api()
    .post("/api/v1/daily-entries")
    .set("Authorization", bearer(await tokenFor("supervisor")))
    .send({ customer_id: customer.id, entry_date: todayInBusinessTz(), session: "morning" });
  return response.body.data.id as number;
}

describe("deliveries", () => {
  it("lets a delivery boy see today's work and complete it once (repeat-safe)", async () => {
    const id = await todayEntry(true);
    const token = await tokenFor("delivery_boy");
    const list = await api().get("/api/v1/deliveries/today").set("Authorization", bearer(token));
    expect(list.body.data.some((d: { id: number; state: string }) => d.id === id && d.state === "pending")).toBe(true);
    const done = await api().patch(`/api/v1/deliveries/${id}/complete`).set("Authorization", bearer(token)).send({});
    expect(done.status).toBe(200);
    expect(done.body.data).toMatchObject({ state: "done", delivered_by: 4, delivered_by_name: "Ravi Kumar" });
    const again = await api().patch(`/api/v1/deliveries/${id}/complete`).set("Authorization", bearer(token)).send({});
    expect(again.body.data.delivered_at).toBe(done.body.data.delivered_at);
  });

  it("asks a supervisor who delivered, and accepts only an active delivery person", async () => {
    const id = await todayEntry(true);
    const token = await tokenFor("supervisor");
    expect((await api().patch(`/api/v1/deliveries/${id}/complete`).set("Authorization", bearer(token)).send({})).status).toBe(422);
    expect((await api().patch(`/api/v1/deliveries/${id}/complete`).set("Authorization", bearer(token)).send({ delivered_by: 2 })).status).toBe(422);
    const ok = await api().patch(`/api/v1/deliveries/${id}/complete`).set("Authorization", bearer(token)).send({ delivered_by: 4 });
    expect(ok.body.data.delivered_by).toBe(4);
  });

  it("never marks a pickup as a home delivery; pickups are confirmed instead", async () => {
    const id = await todayEntry(false);
    const supervisor = await tokenFor("supervisor");
    expect((await api().patch(`/api/v1/deliveries/${id}/complete`).set("Authorization", bearer(supervisor)).send({ delivered_by: 4 })).status).toBe(409);
    const confirm = await api().patch(`/api/v1/deliveries/${id}/pickup-confirm`).set("Authorization", bearer(supervisor));
    expect(confirm.body.data).toMatchObject({ state: "done", pickup_confirmed_by: 2 });
    expect((await api().patch(`/api/v1/deliveries/${id}/pickup-confirm`).set("Authorization", bearer(await tokenFor("delivery_boy")))).status).toBe(403);
  });

  it("keeps a delivery boy to their own history", async () => {
    const other = await createEmployee("delivery_boy");
    const otherSession = await login(other.email, other.password);
    const id = await todayEntry(true);
    await api().patch(`/api/v1/deliveries/${id}/complete`).set("Authorization", bearer(otherSession.token)).send({});
    const ravi = await tokenFor("delivery_boy");
    expect((await api().get(`/api/v1/deliveries/${id}`).set("Authorization", bearer(ravi))).status).toBe(404);
    expect((await api().get(`/api/v1/deliveries/employee/${other.id}`).set("Authorization", bearer(ravi))).status).toBe(403);
    const own = await api().get("/api/v1/deliveries/employee/4").set("Authorization", bearer(ravi));
    expect(own.body.data.every((d: { delivered_by: number }) => d.delivered_by === 4)).toBe(true);
  });

  it("summarises pending and done work for the day", async () => {
    const response = await api().get("/api/v1/deliveries/summary").set("Authorization", bearer(await tokenFor("manager")));
    expect(response.status).toBe(200);
    expect(response.body.data.home_delivery.morning.done).toBeGreaterThanOrEqual(1);
  });
});
