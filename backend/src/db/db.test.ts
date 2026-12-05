import type { PoolClient } from "pg";
import { describe, expect, it } from "vitest";
import { mapPgError } from "./pgErrors.js";
import { pool } from "./pool.js";
import { queryOne } from "./query.js";
import { withTransaction } from "./transaction.js";

/** Runs fn inside a transaction that is always rolled back, returning the error it threw. */
async function errorFrom(fn: (client: PoolClient) => Promise<unknown>): Promise<unknown> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await fn(client);
    return undefined;
  } catch (error) {
    return error;
  } finally {
    await client.query("ROLLBACK");
    client.release();
  }
}

describe("schema and seed", () => {
  it("creates the 15 core tables, the extension tables and the effective_payments view", async () => {
    const rows = await pool.query<{ table_name: string }>(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'",
    );
    const names = new Set(rows.rows.map((row) => row.table_name));
    for (const table of [
      "customers", "employees", "cows", "customer_plans", "bills", "daily_entries", "payments", "message_logs",
      "daily_milk_records", "cow_health_records", "cow_feed_records", "daily_stock", "employee_payments",
      "employee_attendance", "expenses", "refresh_tokens", "password_reset_tokens", "payment_reversals",
      "bill_adjustments", "audit_logs", "idempotency_keys", "effective_payments",
    ]) {
      expect(names.has(table), table).toBe(true);
    }
  });

  it("keeps DATE as YYYY-MM-DD strings and NUMERIC as exact strings", async () => {
    const bill = await queryOne<{ due_date: string; total_charge: string; delivery_charge: string; previous_balance: string }>(
      "SELECT due_date, total_charge, delivery_charge, previous_balance FROM bills WHERE id = 1",
    );
    expect(bill).toEqual({ due_date: "2026-11-29", total_charge: "455.00", delivery_charge: "15.00", previous_balance: "50.00" });
  });

  it("stores Argon2id password hashes for login users and none for helpers", async () => {
    const owner = await queryOne<{ password_hash: string | null }>("SELECT password_hash FROM employees WHERE id = 1");
    const helper = await queryOne<{ password_hash: string | null }>("SELECT password_hash FROM employees WHERE role = 'helper'");
    expect(owner?.password_hash?.startsWith("$argon2id$")).toBe(true);
    expect(helper?.password_hash).toBeNull();
  });

  it("resets identity sequences after explicit-id seed inserts", async () => {
    const created = await withTransaction(async (client) => {
      const row = await queryOne<{ id: number }>(
        "INSERT INTO customers (name, whatsapp_no, address) VALUES ('Sequence Check', '9000000001', 'Test') RETURNING id",
        [],
        client,
      );
      await client.query("DELETE FROM customers WHERE whatsapp_no = '9000000001'");
      return row;
    });
    expect(created?.id).toBeGreaterThan(5);
  });
});

describe("database rules", () => {
  it("blocks a second daily entry for the same customer, date and session (409)", async () => {
    const error = await errorFrom((client) =>
      client.query(
        `INSERT INTO daily_entries (customer_id, entry_date, session, milk_quantity, status, fulfillment_mode, rate_at_time, amount)
         VALUES (1, '2026-11-24', 'morning', 2, 'present', 'home_delivery', 65, 130)`,
      ),
    );
    expect(mapPgError(error)?.status).toBe(409);
  });

  it("blocks overlapping plans for one customer (409)", async () => {
    const error = await errorFrom((client) =>
      client.query(
        `INSERT INTO customer_plans (customer_id, morning_qty, evening_qty, price_agreed, default_price, is_home_delivery, model, start_date)
         VALUES (1, 1, 0, 60, 60, false, 'monthly', '2026-12-01')`,
      ),
    );
    expect(mapPgError(error)?.status).toBe(409);
  });

  it("rejects an amount that is not quantity x rate (422)", async () => {
    const error = await errorFrom((client) =>
      client.query(
        `INSERT INTO daily_entries (customer_id, entry_date, session, milk_quantity, status, fulfillment_mode, rate_at_time, amount)
         VALUES (4, '2026-11-26', 'morning', 0.5, 'present', 'pickup', 66, 34)`,
      ),
    );
    expect(mapPgError(error)?.status).toBe(422);
  });

  it("allows re-billing a period only after the earlier bill is cancelled", async () => {
    const error = await errorFrom(async (client) => {
      await client.query("UPDATE bills SET bill_status = 'cancelled' WHERE id = 2");
      await client.query(
        `INSERT INTO bills (customer_id, bill_number, start_date, end_date, total_milk, milk_charge, delivery_charge,
           previous_balance, total_charge, due_date)
         VALUES (2, 'MILK-TEST-1', '2026-11-20', '2026-11-22', 6, 360, 0, 0, 360, '2026-11-29')`,
      );
    });
    expect(error).toBeUndefined();
  });

  it("hides reversed payments from effective_payments", async () => {
    const error = await errorFrom(async (client) => {
      const count = async () =>
        (await client.query<{ count: number }>("SELECT count(*)::int AS count FROM effective_payments WHERE id = 3")).rows[0]?.count;
      expect(await count()).toBe(1);
      await client.query("INSERT INTO payment_reversals (payment_id, reason) VALUES (3, 'Test reversal')");
      expect(await count()).toBe(0);
    });
    expect(error).toBeUndefined();
  });
});
