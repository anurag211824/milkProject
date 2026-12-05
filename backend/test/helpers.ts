import { SEED_LOGINS } from "../src/db/seed/data.js";
import { queryOne } from "../src/db/query.js";
import { hashPassword } from "../src/modules/auth/passwords.js";
import type { Role } from "@milk/shared";
import request from "supertest";
import { z } from "zod";
import { createApp } from "../src/app.js";

export const app = createApp();
export const api = () => request(app);

const loginBody = z.object({ data: z.object({ accessToken: z.string() }) });

export interface Session {
  token: string;
  cookie: string;
}

/** Reads the refresh cookie ("mb_refresh=...") from a response, without attributes. */
export function refreshCookieFrom(response: request.Response): string {
  const cookies = z.array(z.string()).safeParse(response.headers["set-cookie"]);
  const cookie = cookies.success ? cookies.data.find((value) => value.startsWith("mb_refresh=")) : undefined;
  if (!cookie) throw new Error("No refresh cookie in response");
  return cookie.split(";")[0] ?? "";
}

export async function login(email: string, password: string): Promise<Session> {
  const response = await api().post("/api/v1/auth/login").send({ email, password });
  if (response.status !== 200) throw new Error(`Login failed for ${email}: ${response.status}`);
  return { token: loginBody.parse(response.body).data.accessToken, cookie: refreshCookieFrom(response) };
}

const cache = new Map<string, Promise<Session>>();

/** A signed-in session for a seeded role (cached per test file). */
export function sessionFor(role: Exclude<Role, "helper">): Promise<Session> {
  const seed = SEED_LOGINS.find((item) => item.role === role);
  if (!seed) throw new Error(`No seeded login for ${role}`);
  const existing = cache.get(role);
  if (existing) return existing;
  const created = login(seed.email, seed.password);
  cache.set(role, created);
  return created;
}

export async function tokenFor(role: Exclude<Role, "helper">): Promise<string> {
  return (await sessionFor(role)).token;
}

let counter = 0;

export interface TestEmployee {
  id: number;
  email: string;
  password: string;
}

/** Inserts a throwaway employee (with a login unless role is helper or withLogin is false). */
export async function createEmployee(
  role: Role,
  options: { withLogin?: boolean; isActive?: boolean } = {},
): Promise<TestEmployee> {
  counter += 1;
  const suffix = `${Date.now() % 100000}${counter}`;
  const email = `test.${role}.${suffix}@example.test`;
  const password = "Test@12345";
  const withLogin = options.withLogin ?? true;
  const row = await queryOne<{ id: number }>(
    `INSERT INTO employees (name, phone, email, password_hash, role, joining_date, monthly_salary, is_active)
     VALUES ($1, $2, $3, $4, $5, '2026-01-01', 10000, $6) RETURNING id`,
    [
      `Test ${role} ${suffix}`,
      `7${suffix.padStart(9, "0").slice(-9)}`,
      email,
      withLogin ? await hashPassword(password) : null,
      role,
      options.isActive ?? true,
    ],
  );
  if (!row) throw new Error("Employee insert failed");
  return { id: row.id, email, password };
}

let customerCounter = 0;

export interface TestCustomer {
  id: number;
  name: string;
}

/** Creates a customer with a plan from 1 Jan 2026 through the API (as the owner). */
export async function createCustomer(
  plan: { morning_qty?: number; evening_qty?: number; price_agreed?: number; is_home_delivery?: boolean; delivery_charge_per_day?: number } = {},
): Promise<TestCustomer> {
  customerCounter += 1;
  const suffix = `${Date.now() % 1_000_000}`.padStart(6, "0");
  const name = `Test Customer ${suffix}-${customerCounter}`;
  const response = await api()
    .post("/api/v1/customers")
    .set("Authorization", `Bearer ${await tokenFor("owner")}`)
    .send({
      name,
      whatsapp_no: `8${suffix}${String(customerCounter).padStart(3, "0")}`,
      address: "Test address",
      plan: {
        morning_qty: plan.morning_qty ?? 1,
        evening_qty: plan.evening_qty ?? 0,
        price_agreed: plan.price_agreed ?? 60,
        is_home_delivery: plan.is_home_delivery ?? false,
        delivery_charge_per_day: plan.delivery_charge_per_day ?? 0,
        model: "monthly",
        start_date: "2026-01-01",
      },
    });
  if (response.status !== 201) throw new Error(`Customer create failed: ${response.status} ${JSON.stringify(response.body)}`);
  const parsed = z.object({ data: z.object({ id: z.number() }) }).parse(response.body);
  return { id: parsed.data.id, name };
}

/**
 * A fresh home-delivery customer (2 L morning at Rs. 50, Rs. 5 delivery) with present entries
 * on the given dates, all marked delivered. Ready to bill.
 */
export async function createBillableCustomer(dates: readonly string[]): Promise<TestCustomer> {
  const customer = await createCustomer({ morning_qty: 2, price_agreed: 50, is_home_delivery: true, delivery_charge_per_day: 5 });
  const response = await api()
    .post("/api/v1/daily-entries/bulk")
    .set("Authorization", `Bearer ${await tokenFor("supervisor")}`)
    .send({ entries: dates.map((entry_date) => ({ customer_id: customer.id, entry_date, session: "morning" })) });
  if (response.status !== 201) throw new Error(`Entries failed: ${response.status} ${JSON.stringify(response.body)}`);
  await queryOne("UPDATE daily_entries SET delivered_by = 4, delivered_at = now() WHERE customer_id = $1", [customer.id]);
  return customer;
}

/** Generates a bill through the API as the owner and returns its id. */
export async function generateBill(customerId: number, start: string, end: string): Promise<number> {
  const response = await api()
    .post("/api/v1/bills/generate")
    .set("Authorization", `Bearer ${await tokenFor("owner")}`)
    .send({ customer_id: customerId, start_date: start, end_date: end });
  if (response.status !== 201) throw new Error(`Bill failed: ${response.status} ${JSON.stringify(response.body)}`);
  return z.object({ data: z.object({ id: z.number() }) }).parse(response.body).data.id;
}

let cowCounter = 0;

/** Registers a fresh active cow through the API (as the supervisor) and returns its id. */
export async function createCow(name = "Test cow"): Promise<number> {
  cowCounter += 1;
  const response = await api()
    .post("/api/v1/cows")
    .set("Authorization", `Bearer ${await tokenFor("supervisor")}`)
    .send({ name: `${name} ${cowCounter}-${Date.now() % 100000}`, breed: "Gir", date_of_birth: "2022-01-01", purchase_date: "2023-01-01", purchase_price: 50000 });
  if (response.status !== 201) throw new Error(`Cow create failed: ${response.status} ${JSON.stringify(response.body)}`);
  return z.object({ data: z.object({ id: z.number() }) }).parse(response.body).data.id;
}
