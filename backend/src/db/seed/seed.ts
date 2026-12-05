import { hash } from "@node-rs/argon2";
import type { Queryable } from "../query.js";
import {
  bills, customerPlans, customers, dailyEntries, employees, messageLogs, payments, SEED_LOGINS,
  type SeedLogin, type SeedRow,
} from "./data.js";
import {
  cowFeedRecords, cowHealthRecords, cows, dailyMilkRecords, dailyStock, employeeAttendance, employeePayments, expenses,
} from "./dairyData.js";
import { seedMilkHistory } from "./milkHistory.js";

type SeedTable =
  | "employees" | "customers" | "customer_plans" | "bills" | "daily_entries" | "payments" | "message_logs"
  | "cows" | "daily_milk_records" | "cow_health_records" | "cow_feed_records" | "daily_stock"
  | "employee_payments" | "employee_attendance" | "expenses";

/** Inserts rows in foreign-key order. */
const SEED_PLAN: ReadonlyArray<readonly [SeedTable, readonly SeedRow[]]> = [
  ["employees", employees],
  ["customers", customers],
  ["customer_plans", customerPlans],
  ["bills", bills],
  ["daily_entries", dailyEntries],
  ["payments", payments],
  ["message_logs", messageLogs],
  ["cows", cows],
  ["daily_milk_records", dailyMilkRecords],
  ["cow_health_records", cowHealthRecords],
  ["cow_feed_records", cowFeedRecords],
  ["daily_stock", dailyStock],
  ["employee_payments", employeePayments],
  ["employee_attendance", employeeAttendance],
  ["expenses", expenses],
];

/** Argon2id hash (the @node-rs/argon2 default algorithm). */
export function hashPassword(password: string): Promise<string> {
  return hash(password);
}

async function insertRows(client: Queryable, table: SeedTable, rows: readonly SeedRow[]): Promise<void> {
  for (const row of rows) {
    const columns = Object.keys(row);
    const placeholders = columns.map((_, index) => `$${index + 1}`).join(", ");
    // Table and column names come from the constant seed definitions above, never from input.
    await client.query(`INSERT INTO ${table} (${columns.join(", ")}) VALUES (${placeholders})`, Object.values(row));
  }
}

export interface SeedResult {
  seeded: boolean;
  logins: readonly SeedLogin[];
}

/** Seeds the base data in one transaction. Skips if employees already exist. */
export async function seedDatabase(client: Queryable): Promise<SeedResult> {
  const existing = await client.query<{ count: number }>("SELECT count(*)::int AS count FROM employees");
  if ((existing.rows[0]?.count ?? 0) > 0) return { seeded: false, logins: SEED_LOGINS };

  await client.query("BEGIN");
  try {
    for (const [table, rows] of SEED_PLAN) {
      await insertRows(client, table, rows);
      await client.query(
        `SELECT setval(pg_get_serial_sequence('${table}', 'id'), (SELECT COALESCE(max(id), 0) + 1 FROM ${table}), false)`,
      );
    }
    // Six months of milk per cow (generated ids, after the sequences are reset above).
    await seedMilkHistory(client);
    for (const login of SEED_LOGINS) {
      const passwordHash = await hashPassword(login.password);
      await client.query("UPDATE employees SET password_hash = $1 WHERE id = $2", [passwordHash, login.employeeId]);
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
  return { seeded: true, logins: SEED_LOGINS };
}

export function formatLogins(logins: readonly SeedLogin[]): string {
  const rows = logins.map((login) => `  ${login.role.padEnd(13)} ${login.email.padEnd(32)} ${login.password}`);
  return ["Seeded logins (development only):", ...rows].join("\n");
}
