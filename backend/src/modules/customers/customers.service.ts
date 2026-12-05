import type {
  Bill, CreateCustomerInput, Customer, CustomerRangeQuery, CustomersQuery, Pagination, Payment, UpdateCustomerInput,
} from "@milk/shared";
import type { Queryable } from "../../db/query.js";
import { withTransaction } from "../../db/transaction.js";
import { ApiError } from "../../kernel/ApiError.js";
import { todayInBusinessTz } from "../../kernel/dates.js";
import { iso } from "../../kernel/mapping.js";
import { buildPagination } from "../../kernel/pagination.js";
import { writeAudit, type AuditContext } from "../audit-logs/audit.repository.js";
import { listBills, toBill } from "../bills/bills.repository.js";
import { findPlansActiveOn, toPlan } from "../customer-plans/plans.repository.js";
import { insertForCustomer } from "../customer-plans/plans.service.js";
import { listPayments, toPayment } from "../payments/payments.repository.js";
import * as repo from "./customers.repository.js";

async function withActivePlans(rows: repo.CustomerRow[], db?: Queryable): Promise<Customer[]> {
  const plans = await findPlansActiveOn(rows.map((row) => row.id), todayInBusinessTz(), db);
  const byCustomer = new Map(plans.map((plan) => [plan.customer_id, toPlan(plan)]));
  return rows.map((row) => ({ ...row, created_at: iso(row.created_at), active_plan: byCustomer.get(row.id) ?? null }));
}

export async function list(q: CustomersQuery): Promise<{ rows: Customer[]; pagination: Pagination }> {
  const { rows, total } = await repo.listCustomers(q, todayInBusinessTz());
  return { rows: await withActivePlans(rows), pagination: buildPagination(q, total) };
}

export async function get(id: number, db?: Queryable): Promise<Customer> {
  const row = await repo.findCustomer(id, db);
  if (!row) throw ApiError.notFound("Customer not found");
  const [customer] = await withActivePlans([row], db);
  if (!customer) throw ApiError.notFound("Customer not found");
  return customer;
}

/** 404 unless the customer exists (sub-resources use it before listing). */
export async function ensureExists(id: number): Promise<void> {
  if (!(await repo.findCustomer(id))) throw ApiError.notFound("Customer not found");
}

async function ensureWhatsappFree(whatsapp: string, exceptId: number | null, db: Queryable): Promise<void> {
  const owner = await repo.whatsappTakenBy(whatsapp, exceptId, db);
  if (owner) {
    throw new ApiError(409, `This WhatsApp number already belongs to ${owner}`, [
      { path: "whatsapp_no", message: `Already used by ${owner}` },
    ]);
  }
}

/** Creates a customer and, optionally, their first milk plan in one transaction. */
export async function create(input: CreateCustomerInput, audit: AuditContext): Promise<Customer> {
  return withTransaction(async (client) => {
    await ensureWhatsappFree(input.whatsapp_no, null, client);
    const id = await repo.insertCustomer(input, client);
    if (input.plan) await insertForCustomer(id, input.plan, client);
    const customer = await get(id, client);
    await writeAudit(audit, { action: "customers.create", entity: "customers", entityId: id, after: customer }, client);
    return customer;
  });
}

export async function update(id: number, input: UpdateCustomerInput, audit: AuditContext): Promise<Customer> {
  return withTransaction(async (client) => {
    const before = await repo.lockCustomer(id, client);
    if (!before) throw ApiError.notFound("Customer not found");
    if (input.whatsapp_no) await ensureWhatsappFree(input.whatsapp_no, id, client);
    await repo.updateCustomer(
      id,
      { name: input.name ?? before.name, whatsapp_no: input.whatsapp_no ?? before.whatsapp_no, address: input.address ?? before.address },
      client,
    );
    const after = await get(id, client);
    await writeAudit(audit, { action: "customers.update", entity: "customers", entityId: id, before, after }, client);
    return after;
  });
}

/** Deactivating keeps every record; the customer simply leaves the daily register and missing-entry lists. */
export async function setStatus(id: number, isActive: boolean, audit: AuditContext): Promise<Customer> {
  return withTransaction(async (client) => {
    const before = await repo.lockCustomer(id, client);
    if (!before) throw ApiError.notFound("Customer not found");
    await repo.setCustomerActive(id, isActive, client);
    await writeAudit(
      audit,
      { action: isActive ? "customers.activate" : "customers.deactivate", entity: "customers", entityId: id, before: { is_active: before.is_active }, after: { is_active: isActive } },
      client,
    );
    return get(id, client);
  });
}

export async function bills(id: number, q: CustomerRangeQuery): Promise<{ rows: Bill[]; pagination: Pagination }> {
  await ensureExists(id);
  const today = todayInBusinessTz();
  const { rows, total } = await listBills({ customerId: id, startDate: q.startDate, endDate: q.endDate, page: q.page, limit: q.limit });
  return { rows: rows.map((row) => toBill(row, today)), pagination: buildPagination(q, total) };
}

export async function payments(id: number, q: CustomerRangeQuery): Promise<{ rows: Payment[]; pagination: Pagination }> {
  await ensureExists(id);
  const { rows, total } = await listPayments({ customerId: id, startDate: q.startDate, endDate: q.endDate, page: q.page, limit: q.limit });
  return { rows: rows.map(toPayment), pagination: buildPagination(q, total) };
}
