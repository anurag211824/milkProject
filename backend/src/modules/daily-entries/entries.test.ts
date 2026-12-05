import { describe, expect, it } from "vitest";
import { queryOne } from "../../db/query.js";
import { addDays, todayInBusinessTz } from "../../kernel/dates.js";
import { api, createCustomer, tokenFor } from "../../../test/helpers.js";
import { resolveEntry } from "./entryRules.js";

const auth = async (role: Parameters<typeof tokenFor>[0] = "supervisor") => `Bearer ${await tokenFor(role)}`;
const post = async (body: object) => api().post("/api/v1/daily-entries").set("Authorization", await auth()).send(body);

describe("entry rules (pure)", () => {
  const plan = { morning_qty: "1.500", evening_qty: "0.000", price_agreed: "62.00", is_home_delivery: true };

  it("defaults litres, rate and mode from the plan and computes the amount exactly", () => {
    const result = resolveEntry({ session: "morning", status: "present" }, plan);
    expect(result).toEqual({
      ok: true,
      values: { status: "present", milk_quantity: "1.500", rate_at_time: "62.00", amount: "93.00", fulfillment_mode: "home_delivery" },
    });
  });

  it("forces absent entries to 0 litres and 0 amount, and rejects a wrong amount", () => {
    const absent = resolveEntry({ session: "morning", status: "absent", milk_quantity: 2 }, plan);
    expect(absent.ok && absent.values.milk_quantity).toBe("0.000");
    const wrong = resolveEntry({ session: "morning", status: "present", milk_quantity: 1.255, rate_at_time: 65, amount: 81.57 }, plan);
    expect(wrong.ok).toBe(false);
    const right = resolveEntry({ session: "morning", status: "present", milk_quantity: 1.255, rate_at_time: 65, amount: 81.58 }, plan);
    expect(right.ok).toBe(true);
  });
});

describe("daily entries", () => {
  it("creates an entry from plan defaults with exact decimals", async () => {
    const customer = await createCustomer({ morning_qty: 1.255, price_agreed: 65 });
    const response = await post({ customer_id: customer.id, entry_date: "2026-11-26", session: "morning" });
    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({ milk_quantity: 1.255, rate_at_time: 65, amount: 81.58, fulfillment_mode: "pickup" });
    const stored = await queryOne<{ amount: string }>("SELECT amount FROM daily_entries WHERE id = $1", [response.body.data.id]);
    expect(stored?.amount).toBe("81.58");
  });

  it("blocks a second entry for the same customer, date and session (409)", async () => {
    const customer = await createCustomer();
    expect((await post({ customer_id: customer.id, entry_date: "2026-11-26", session: "morning" })).status).toBe(201);
    const duplicate = await post({ customer_id: customer.id, entry_date: "2026-11-26", session: "morning" });
    expect(duplicate.status).toBe(409);
  });

  it("rejects future dates, a mismatched amount, and customers without a plan on the date", async () => {
    const customer = await createCustomer();
    expect((await post({ customer_id: customer.id, entry_date: addDays(todayInBusinessTz(), 1), session: "morning" })).status).toBe(422);
    expect((await post({ customer_id: customer.id, entry_date: "2026-11-27", session: "morning", amount: 1 })).status).toBe(422);
    expect((await post({ customer_id: customer.id, entry_date: "2025-12-31", session: "morning" })).status).toBe(409);
  });

  it("blocks editing or deleting a billed entry (409)", async () => {
    const token = await auth("owner");
    const billed = await queryOne<{ id: number }>("SELECT id FROM daily_entries WHERE bill_id = 1 LIMIT 1");
    const edit = await api().patch(`/api/v1/daily-entries/${billed?.id}`).set("Authorization", token).send({ milk_quantity: 5 });
    expect(edit.status).toBe(409);
    const remove = await api().delete(`/api/v1/daily-entries/${billed?.id}`).set("Authorization", token);
    expect(remove.status).toBe(409);
  });

  it("edits, marks absent and deletes an unbilled entry with audit rows", async () => {
    const customer = await createCustomer({ morning_qty: 2 });
    const created = await post({ customer_id: customer.id, entry_date: "2026-11-28", session: "morning" });
    const id: number = created.body.data.id;
    const edited = await api().patch(`/api/v1/daily-entries/${id}`).set("Authorization", await auth()).send({ milk_quantity: 2.5 });
    expect(edited.body.data).toMatchObject({ milk_quantity: 2.5, amount: 150 });
    const absent = await api().post(`/api/v1/daily-entries/${id}/mark-absent`).set("Authorization", await auth());
    expect(absent.body.data).toMatchObject({ status: "absent", milk_quantity: 0, amount: 0 });
    expect((await api().delete(`/api/v1/daily-entries/${id}`).set("Authorization", await auth())).status).toBe(204);
    const audit = await queryOne<{ count: number }>(
      "SELECT count(*)::int AS count FROM audit_logs WHERE entity = 'daily_entries' AND entity_id = $1",
      [String(id)],
    );
    expect(audit?.count).toBe(3);
  });

  it("saves a bulk list all-or-nothing and lists bad rows by index (422)", async () => {
    const a = await createCustomer();
    const b = await createCustomer();
    const bad = await api()
      .post("/api/v1/daily-entries/bulk")
      .set("Authorization", await auth())
      .send({ entries: [
        { customer_id: a.id, entry_date: "2026-11-29", session: "morning" },
        { customer_id: 999999, entry_date: "2026-11-29", session: "morning" },
        { customer_id: a.id, entry_date: "2026-11-29", session: "morning" },
      ] });
    expect(bad.status).toBe(422);
    expect(bad.body.errors.map((e: { path: string }) => e.path)).toEqual(["entries.1.customer_id", "entries.2.session"]);
    expect((await api().get(`/api/v1/customers/${a.id}/entries`).set("Authorization", await auth("owner"))).body.data).toHaveLength(0);

    const good = await api()
      .post("/api/v1/daily-entries/bulk")
      .set("Authorization", await auth())
      .send({ entries: [{ customer_id: a.id, entry_date: "2026-11-29", session: "morning" }, { customer_id: b.id, entry_date: "2026-11-29", session: "morning", status: "absent" }] });
    expect(good.status).toBe(201);
    expect(good.body.data).toHaveLength(2);
  });

  it("shows the register, missing customers and the day summary", async () => {
    const customer = await createCustomer({ morning_qty: 1, evening_qty: 1 });
    const today = todayInBusinessTz();
    const missing = await api().get(`/api/v1/daily-entries/missing?date=${today}`).set("Authorization", await auth());
    expect(missing.body.data.filter((m: { customer_id: number }) => m.customer_id === customer.id)).toHaveLength(2);
    await post({ customer_id: customer.id, entry_date: today, session: "evening" });
    const register = await api().get(`/api/v1/daily-entries/register?date=${today}&session=evening`).set("Authorization", await auth());
    const row = register.body.data.rows.find((r: { customer_id: number }) => r.customer_id === customer.id);
    expect(row.entry).toMatchObject({ session: "evening", milk_quantity: 1 });
    expect(row.whatsapp_no).toMatch(/^\d{10}$/);
    const summary = await api().get(`/api/v1/daily-entries/summary?date=${today}`).set("Authorization", await auth());
    expect(summary.body.data.by_session.evening.entries).toBeGreaterThanOrEqual(1);
  });

  it("returns a customer's day-by-day calendar for the activity grid", async () => {
    const response = await api().get("/api/v1/daily-entries/customer/2/calendar?startDate=2026-11-01&endDate=2026-11-30").set("Authorization", await auth("owner"));
    expect(response.status).toBe(200);
    const day = response.body.data.days.find((d: { date: string }) => d.date === "2026-11-24");
    expect(day).toMatchObject({ litres: 1, morning: { status: "present" }, evening: { status: "absent" } });
    expect(response.body.data.totals.absent_sessions).toBe(1);
  });
});
