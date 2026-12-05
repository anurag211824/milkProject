import type { MessageLog, MessageStatus, MessageType, MessagesQuery } from "@milk/shared";
import { query, queryOne, type Queryable } from "../../db/query.js";
import { iso, isoOrNull } from "../../kernel/mapping.js";
import { pageOffset, SqlFilter } from "../../kernel/pagination.js";

export interface MessageRow {
  id: number;
  customer_id: number;
  customer_name: string;
  bill_id: number | null;
  bill_number: string | null;
  payment_id: number | null;
  type: MessageType;
  phone: string;
  status: MessageStatus;
  provider_message_id: string | null;
  error_message: string | null;
  sent_by: number | null;
  sent_by_name: string | null;
  created_at: Date;
  sent_at: Date | null;
}

const SELECT = `SELECT m.id, m.customer_id, c.name AS customer_name, m.bill_id, b.bill_number, m.payment_id, m.type, m.phone,
    m.status, m.provider_message_id, m.error_message, m.sent_by, e.name AS sent_by_name, m.created_at, m.sent_at
  FROM message_logs m JOIN customers c ON c.id = m.customer_id
  LEFT JOIN bills b ON b.id = m.bill_id LEFT JOIN employees e ON e.id = m.sent_by`;

export function toMessage(row: MessageRow): MessageLog {
  return { ...row, created_at: iso(row.created_at), sent_at: isoOrNull(row.sent_at) };
}

export async function listMessages(q: MessagesQuery): Promise<{ rows: MessageRow[]; total: number }> {
  const filter = new SqlFilter();
  if (q.status) filter.add("m.status = ?", q.status);
  if (q.type) filter.add("m.type = ?", q.type);
  if (q.customer_id) filter.add("m.customer_id = ?", q.customer_id);
  if (q.bill_id) filter.add("m.bill_id = ?", q.bill_id);
  if (q.startDate) filter.add("m.created_at >= ?::date", q.startDate);
  if (q.endDate) filter.add("m.created_at < (?::date + 1)", q.endDate);
  const where = filter.where();
  const count = await queryOne<{ total: number }>(`SELECT count(*)::int AS total FROM message_logs m ${where}`, filter.params);
  const limit = filter.param(q.limit);
  const offset = filter.param(pageOffset(q));
  const direction = q.order === "asc" ? "ASC" : "DESC";
  const rows = await query<MessageRow>(`${SELECT} ${where} ORDER BY m.created_at ${direction}, m.id ${direction} LIMIT ${limit} OFFSET ${offset}`, filter.params);
  return { rows, total: count?.total ?? 0 };
}

export function findMessage(id: number, db?: Queryable): Promise<MessageRow | undefined> {
  return queryOne<MessageRow>(`${SELECT} WHERE m.id = $1`, [id], db);
}

export async function insertPending(
  values: { customer_id: number; bill_id: number | null; payment_id: number | null; type: MessageType; phone: string; sent_by: number },
  db?: Queryable,
): Promise<number> {
  const row = await queryOne<{ id: number }>(
    `INSERT INTO message_logs (customer_id, bill_id, payment_id, type, phone, status, sent_by)
     VALUES ($1, $2, $3, $4, $5, 'pending', $6) RETURNING id`,
    [values.customer_id, values.bill_id, values.payment_id, values.type, values.phone, values.sent_by],
    db,
  );
  if (!row) throw new Error("Message insert returned no row");
  return row.id;
}

export async function markSent(id: number, providerMessageId: string): Promise<void> {
  await query(
    "UPDATE message_logs SET provider_message_id = $2, status = 'sent', sent_at = now(), error_message = NULL WHERE id = $1 AND status = 'pending'",
    [id, providerMessageId],
  );
}

export async function markFailed(id: number, error: string): Promise<void> {
  await query("UPDATE message_logs SET status = 'failed', error_message = $2 WHERE id = $1", [id, error.slice(0, 500)]);
}

/** A failed message goes back to pending for a retry (the old provider id is cleared). */
export async function resetForRetry(id: number, db: Queryable): Promise<void> {
  await query("UPDATE message_logs SET status = 'pending', provider_message_id = NULL, error_message = NULL, sent_at = NULL WHERE id = $1", [id], db);
}

/**
 * Applies a provider status update. Status only moves forward (pending, sent, delivered, read);
 * "failed" is accepted only before delivery. Replays and out-of-order updates change nothing.
 */
export async function applyStatus(providerMessageId: string, status: "sent" | "delivered" | "read" | "failed", error: string | null): Promise<boolean> {
  const result = await query<{ id: number }>(
    `UPDATE message_logs SET status = $2::text,
       error_message = CASE WHEN $2::text = 'failed' THEN $3::text ELSE error_message END,
       sent_at = COALESCE(sent_at, CASE WHEN $2::text <> 'failed' THEN now() END)
     WHERE provider_message_id = $1
       AND CASE WHEN $2::text = 'failed' THEN status IN ('pending', 'sent')
                ELSE status <> 'failed'
                  AND array_position(ARRAY['pending','sent','delivered','read'], $2::text)
                    > array_position(ARRAY['pending','sent','delivered','read'], status::text) END
     RETURNING id`,
    [providerMessageId, status, error],
  );
  return result.length > 0;
}

export async function recentReminderExists(billId: number, hours: number, db?: Queryable): Promise<boolean> {
  const row = await queryOne<{ id: number }>(
    `SELECT id FROM message_logs WHERE bill_id = $1 AND type = 'reminder' AND status <> 'failed'
       AND created_at > now() - make_interval(hours => $2) LIMIT 1`,
    [billId, hours],
    db,
  );
  return row !== undefined;
}
