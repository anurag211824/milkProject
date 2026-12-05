import type { AuthUser, CreatePaymentInput, Pagination, Payment, PaymentsQuery, ReversePaymentInput } from "@milk/shared";
import { queryOne, type Queryable } from "../../db/query.js";
import { withTransaction } from "../../db/transaction.js";
import { ApiError } from "../../kernel/ApiError.js";
import { todayInBusinessTz } from "../../kernel/dates.js";
import { dec, money } from "../../kernel/money.js";
import { buildPagination } from "../../kernel/pagination.js";
import { hasPermission } from "../../kernel/permissions.js";
import { writeAudit, type AuditContext } from "../audit-logs/audit.repository.js";
import { findBill, refreshBillPayments } from "../bills/bills.repository.js";
import { findPayment, insertPayment, listPayments, toPayment, type PaymentListFilter } from "./payments.repository.js";

type Paged<T> = { rows: T[]; pagination: Pagination };

/** Delivery boys (payments:own) see only the money they collected themselves. */
function ownOnly(user: AuthUser): boolean {
  return !hasPermission(user, "payments:read");
}

export async function list(q: PaymentsQuery, user: AuthUser, extra: Partial<PaymentListFilter> = {}): Promise<Paged<Payment>> {
  const filter: PaymentListFilter = {
    customerId: q.customer_id, billId: q.bill_id, receivedBy: q.received_by, mode: q.mode, paidOn: q.paid_on,
    startDate: q.startDate, endDate: q.endDate, reversed: q.reversed, order: q.order, page: q.page, limit: q.limit, ...extra,
  };
  if (ownOnly(user)) filter.receivedBy = user.id;
  const { rows, total } = await listPayments(filter);
  return { rows: rows.map(toPayment), pagination: buildPagination(q, total) };
}

export async function get(id: number, user: AuthUser, db?: Queryable): Promise<Payment> {
  const row = await findPayment(id, db);
  if (!row || (ownOnly(user) && row.received_by !== user.id)) throw ApiError.notFound("Payment not found");
  return toPayment(row);
}

async function chooseReceiver(input: CreatePaymentInput, user: AuthUser, db: Queryable): Promise<number> {
  if (!hasPermission(user, "payments:write")) {
    if (input.received_by !== undefined && input.received_by !== user.id) throw ApiError.forbidden("You can only record money you collected");
    return user.id;
  }
  const id = input.received_by ?? user.id;
  const person = await queryOne<{ id: number }>("SELECT id FROM employees WHERE id = $1 AND is_active", [id], db);
  if (!person) throw ApiError.unprocessable("Choose who received the money", [{ path: "received_by", message: "Not an active employee" }]);
  return id;
}

/**
 * Records money received. Against a bill: the bill must be this customer's latest open bill and
 * the amount cannot exceed what is still due. Without a bill: an advance for the next bill.
 */
export async function create(input: CreatePaymentInput, user: AuthUser, audit: AuditContext): Promise<Payment> {
  return withTransaction(async (client) => {
    const today = todayInBusinessTz();
    const paidOn = input.paid_on ?? today;
    if (paidOn > today) throw ApiError.unprocessable("The payment date cannot be in the future", [{ path: "paid_on", message: "Pick today or earlier" }]);
    const customer = await queryOne<{ id: number }>("SELECT id FROM customers WHERE id = $1", [input.customer_id], client);
    if (!customer) throw ApiError.unprocessable("Customer not found", [{ path: "customer_id", message: "Choose an existing customer" }]);
    const receivedBy = await chooseReceiver(input, user, client);
    if (input.bill_id !== undefined) {
      await client.query("SELECT id FROM bills WHERE id = $1 FOR UPDATE", [input.bill_id]);
      const bill = await findBill(input.bill_id, client);
      if (!bill) throw ApiError.unprocessable("Bill not found", [{ path: "bill_id", message: "Choose an existing bill" }]);
      if (bill.customer_id !== input.customer_id) throw ApiError.unprocessable("This bill belongs to another customer", [{ path: "bill_id", message: "Bill of another customer" }]);
      if (bill.bill_status === "cancelled") throw ApiError.conflict("This bill was cancelled");
      if (bill.is_superseded) throw ApiError.conflict("This bill's balance was carried into a newer bill. Please pay the latest bill.");
      const due = dec(bill.total_charge).minus(bill.amount_paid);
      if (dec(input.amount).gt(due)) {
        throw ApiError.unprocessable(`Only ${money(due).toFixed(2)} is still due on this bill`, [
          { path: "amount", message: `At most ${money(due).toFixed(2)}. Record extra money as an advance.` },
        ]);
      }
    }
    const id = await insertPayment(
      { customer_id: input.customer_id, bill_id: input.bill_id ?? null, received_by: receivedBy, amount: input.amount, paid_on: paidOn, mode: input.mode, note: input.note ?? null },
      client,
    );
    if (input.bill_id !== undefined) await refreshBillPayments(input.bill_id, client);
    const payment = await get(id, user, client);
    await writeAudit(audit, { action: "payments.create", entity: "payments", entityId: id, after: payment }, client);
    return payment;
  });
}

/** Never deletes: adds a reversal (once per payment) and recomputes the bill. */
export async function reverse(id: number, input: ReversePaymentInput, user: AuthUser, audit: AuditContext): Promise<Payment> {
  return withTransaction(async (client) => {
    const locked = await queryOne<{ id: number; bill_id: number | null }>("SELECT id, bill_id FROM payments WHERE id = $1 FOR UPDATE", [id], client);
    if (!locked) throw ApiError.notFound("Payment not found");
    const already = await queryOne<{ id: number }>("SELECT id FROM payment_reversals WHERE payment_id = $1", [id], client);
    if (already) throw ApiError.conflict("This payment was already reversed");
    if (locked.bill_id !== null) {
      await client.query("SELECT id FROM bills WHERE id = $1 FOR UPDATE", [locked.bill_id]);
      const bill = await findBill(locked.bill_id, client);
      if (bill?.is_superseded) throw ApiError.conflict("This bill was already carried into a newer bill, so its payments can no longer be reversed");
    }
    const before = await get(id, user, client);
    await client.query("INSERT INTO payment_reversals (payment_id, reason, reversed_by) VALUES ($1, $2, $3)", [id, input.reason, audit.actorId]);
    if (locked.bill_id !== null) await refreshBillPayments(locked.bill_id, client);
    const after = await get(id, user, client);
    await writeAudit(audit, { action: "payments.reverse", entity: "payments", entityId: id, before, after: { ...after, reason: input.reason } }, client);
    return after;
  });
}
