import type { AuthUser, MessageLog, MessagesQuery, Pagination } from "@milk/shared";
import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { queryOne } from "../../db/query.js";
import { withTransaction } from "../../db/transaction.js";
import { getProvider, ProviderError, type OutgoingMessage } from "../../integrations/whatsapp/provider.js";
import { ApiError } from "../../kernel/ApiError.js";
import { buildPagination } from "../../kernel/pagination.js";
import { get as getBill } from "../bills/bills.service.js";
import { customerLedger } from "../customers/ledger.js";
import { findPayment, toPayment } from "../payments/payments.repository.js";
import * as repo from "./messages.repository.js";
import { billMessage, receiptMessage, reminderMessage } from "./messageText.js";

export async function list(q: MessagesQuery): Promise<{ rows: MessageLog[]; pagination: Pagination }> {
  const { rows, total } = await repo.listMessages(q);
  return { rows: rows.map(repo.toMessage), pagination: buildPagination(q, total) };
}

export async function get(id: number): Promise<MessageLog> {
  const row = await repo.findMessage(id);
  if (!row) throw ApiError.notFound("Message not found");
  return repo.toMessage(row);
}

/** Status updates from the webhook or the mock provider. Returns whether anything changed. */
export function applyStatus(providerMessageId: string, status: "sent" | "delivered" | "read" | "failed", error: string | null = null): Promise<boolean> {
  return repo.applyStatus(providerMessageId, status, error);
}

/** Calls the provider for a pending log row; the row ends up sent or failed (with a safe reason). */
async function deliver(logId: number, outgoing: OutgoingMessage): Promise<MessageLog> {
  const provider = getProvider();
  try {
    const { providerMessageId } = await provider.send(outgoing);
    await repo.markSent(logId, providerMessageId);
    provider.afterSent?.(providerMessageId, (id, status) => applyStatus(id, status).then(() => undefined));
  } catch (error) {
    const reason = error instanceof ProviderError ? error.message : "Sending failed. Try again later.";
    logger.warn({ err: error, logId }, "WhatsApp send failed");
    await repo.markFailed(logId, reason);
  }
  return get(logId);
}

async function customerPhone(customerId: number): Promise<string> {
  const row = await queryOne<{ whatsapp_no: string }>("SELECT whatsapp_no FROM customers WHERE id = $1", [customerId]);
  if (!row) throw ApiError.notFound("Customer not found");
  return row.whatsapp_no;
}

async function outgoingFor(type: MessageLog["type"], billId: number | null, paymentId: number | null, phone: string): Promise<OutgoingMessage> {
  if (type === "payment_receipt") {
    const row = paymentId === null ? undefined : await findPayment(paymentId);
    if (!row) throw ApiError.notFound("Payment not found");
    if (row.is_reversed) throw ApiError.conflict("This payment was reversed; no receipt is sent");
    const ledger = await customerLedger(row.customer_id);
    return receiptMessage(toPayment(row), Math.max(0, ledger.closing_balance), phone);
  }
  if (billId === null) throw ApiError.notFound("Bill not found");
  const bill = await getBill(billId);
  return type === "bill" ? billMessage(bill, phone) : reminderMessage(bill, phone);
}

export async function sendBill(billId: number, user: AuthUser): Promise<MessageLog> {
  const bill = await getBill(billId);
  if (bill.bill_status === "cancelled") throw ApiError.conflict("This bill was cancelled");
  const phone = await customerPhone(bill.customer_id);
  const id = await repo.insertPending({ customer_id: bill.customer_id, bill_id: billId, payment_id: null, type: "bill", phone, sent_by: user.id });
  return deliver(id, billMessage(bill, phone));
}

/** Reminder for an open bill; at most one (not failed) per bill every REMINDER_COOLDOWN_HOURS. */
export async function remind(billId: number, user: AuthUser): Promise<MessageLog> {
  const bill = await getBill(billId);
  if (bill.bill_status === "cancelled" || bill.bill_status === "paid") throw ApiError.conflict("Nothing is due on this bill");
  if (bill.is_superseded) throw ApiError.conflict("This bill was carried into a newer bill; remind about the latest bill");
  const phone = await customerPhone(bill.customer_id);
  const id = await withTransaction(async (client) => {
    // Serialise reminders per bill so two clicks cannot both pass the cooldown check.
    await client.query("SELECT pg_advisory_xact_lock(hashtext('reminder-' || $1::text))", [billId]);
    if (await repo.recentReminderExists(billId, env.REMINDER_COOLDOWN_HOURS, client)) {
      throw ApiError.conflict(`A reminder for this bill was already sent in the last ${env.REMINDER_COOLDOWN_HOURS} hours`);
    }
    return repo.insertPending({ customer_id: bill.customer_id, bill_id: billId, payment_id: null, type: "reminder", phone, sent_by: user.id }, client);
  });
  return deliver(id, reminderMessage(bill, phone));
}

export async function sendReceipt(paymentId: number, user: AuthUser): Promise<MessageLog> {
  const row = await findPayment(paymentId);
  if (!row) throw ApiError.notFound("Payment not found");
  const phone = await customerPhone(row.customer_id);
  const outgoing = await outgoingFor("payment_receipt", row.bill_id, paymentId, phone);
  const id = await repo.insertPending({ customer_id: row.customer_id, bill_id: row.bill_id, payment_id: paymentId, type: "payment_receipt", phone, sent_by: user.id });
  return deliver(id, outgoing);
}

/** Sends a failed message again (same row, same text, fresh provider id). */
export async function retry(id: number): Promise<MessageLog> {
  const message = await get(id);
  if (message.status !== "failed") throw ApiError.conflict("Only failed messages can be sent again");
  const outgoing = await outgoingFor(message.type, message.bill_id, message.payment_id, message.phone);
  await withTransaction((client) => repo.resetForRetry(id, client));
  return deliver(id, outgoing);
}
