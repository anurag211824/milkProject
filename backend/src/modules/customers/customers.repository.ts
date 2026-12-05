import type { CustomersQuery } from "@milk/shared";
import { query, queryOne, type Queryable } from "../../db/query.js";
import { orderBy, pageOffset, SqlFilter } from "../../kernel/pagination.js";
import { likePattern } from "../../kernel/sql.js";

export interface CustomerRow {
  id: number;
  name: string;
  whatsapp_no: string;
  address: string;
  is_active: boolean;
  created_at: Date;
}

const COLUMNS = "c.id, c.name, c.whatsapp_no, c.address, c.is_active, c.created_at";
const SORT = { name: "c.name", created_at: "c.created_at", id: "c.id" } as const;
const ACTIVE_PLAN = "p.start_date <= ?::date AND (p.end_date IS NULL OR p.end_date >= ?::date)";

export async function listCustomers(q: CustomersQuery, today: string): Promise<{ rows: CustomerRow[]; total: number }> {
  const filter = new SqlFilter();
  if (q.search) filter.add("(c.name ILIKE ? OR c.whatsapp_no ILIKE ? OR c.address ILIKE ?)", likePattern(q.search));
  if (q.is_active !== undefined) filter.add("c.is_active = ?", q.is_active);
  if (q.delivery || q.model) {
    // Plan filters look at the plan covering today.
    const todayParam = filter.param(today);
    const parts = [`p.customer_id = c.id`, ACTIVE_PLAN.replaceAll("?", todayParam)];
    if (q.delivery) parts.push(`p.is_home_delivery = ${filter.param(q.delivery === "home_delivery")}`);
    if (q.model) parts.push(`p.model = ${filter.param(q.model)}`);
    filter.raw(`EXISTS (SELECT 1 FROM customer_plans p WHERE ${parts.join(" AND ")})`);
  }
  const where = filter.where();
  const count = await queryOne<{ total: number }>(`SELECT count(*)::int AS total FROM customers c ${where}`, filter.params);
  const limit = filter.param(q.limit);
  const offset = filter.param(pageOffset(q));
  const rows = await query<CustomerRow>(
    `SELECT ${COLUMNS} FROM customers c ${where} ${orderBy(SORT, q.sortBy, q.order, "c.id")} LIMIT ${limit} OFFSET ${offset}`,
    filter.params,
  );
  return { rows, total: count?.total ?? 0 };
}

export function findCustomer(id: number, db?: Queryable): Promise<CustomerRow | undefined> {
  return queryOne<CustomerRow>(`SELECT ${COLUMNS} FROM customers c WHERE c.id = $1`, [id], db);
}

export function lockCustomer(id: number, db: Queryable): Promise<CustomerRow | undefined> {
  return queryOne<CustomerRow>(`SELECT ${COLUMNS} FROM customers c WHERE c.id = $1 FOR UPDATE`, [id], db);
}

export async function whatsappTakenBy(whatsapp: string, exceptId: number | null, db: Queryable): Promise<string | null> {
  const row = await queryOne<{ name: string }>(
    "SELECT name FROM customers WHERE whatsapp_no = $1 AND id IS DISTINCT FROM $2",
    [whatsapp, exceptId],
    db,
  );
  return row?.name ?? null;
}

export async function insertCustomer(
  values: { name: string; whatsapp_no: string; address: string; is_active: boolean },
  db: Queryable,
): Promise<number> {
  const row = await queryOne<{ id: number }>(
    "INSERT INTO customers (name, whatsapp_no, address, is_active) VALUES ($1, $2, $3, $4) RETURNING id",
    [values.name, values.whatsapp_no, values.address, values.is_active],
    db,
  );
  if (!row) throw new Error("Customer insert returned no row");
  return row.id;
}

export async function updateCustomer(
  id: number,
  values: { name: string; whatsapp_no: string; address: string },
  db: Queryable,
): Promise<void> {
  await query("UPDATE customers SET name = $2, whatsapp_no = $3, address = $4 WHERE id = $1", [id, values.name, values.whatsapp_no, values.address], db);
}

export async function setCustomerActive(id: number, isActive: boolean, db: Queryable): Promise<void> {
  await query("UPDATE customers SET is_active = $2 WHERE id = $1", [id, isActive], db);
}
