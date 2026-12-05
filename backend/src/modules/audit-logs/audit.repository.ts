import { query, type Queryable } from "../../db/query.js";

export interface AuditContext {
  actorId: number | null;
  requestId: string | null;
}

export interface AuditEntry {
  action: string;
  entity: string;
  entityId: string | number | null;
  before?: unknown;
  after?: unknown;
}

const SECRET_KEYS = new Set(["password_hash", "password", "token", "token_hash"]);

/** Copies a value for the audit trail, dropping secret fields. */
function scrub(value: unknown): unknown {
  if (value === undefined) return null;
  return JSON.parse(JSON.stringify(value, (key, item: unknown) => (SECRET_KEYS.has(key) ? undefined : item)));
}

/** Writes one audit row. Call inside the same transaction as the change when there is one. */
export async function writeAudit(ctx: AuditContext, entry: AuditEntry, db?: Queryable): Promise<void> {
  await query(
    `INSERT INTO audit_logs (actor_id, action, entity, entity_id, before_data, after_data, request_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      ctx.actorId,
      entry.action,
      entry.entity,
      entry.entityId === null ? null : String(entry.entityId),
      entry.before === undefined ? null : JSON.stringify(scrub(entry.before)),
      entry.after === undefined ? null : JSON.stringify(scrub(entry.after)),
      ctx.requestId,
    ],
    db,
  );
}
