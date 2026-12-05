import { z } from "zod";
import { dateSchema, idSchema, listQueryShape } from "./common.js";

export const auditLogsQuerySchema = z
  .object({
    ...listQueryShape,
    entity: z.string().trim().max(50).optional(),
    entity_id: z.string().trim().max(50).optional(),
    actor_id: idSchema.optional(),
    action: z.string().trim().max(50).optional(),
    startDate: dateSchema.optional(),
    endDate: dateSchema.optional(),
    order: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict();
export type AuditLogsQuery = z.infer<typeof auditLogsQuerySchema>;

export const auditLogSchema = z.object({
  id: z.number().int(),
  actor_id: z.number().int().nullable(),
  actor_name: z.string().nullable(),
  action: z.string(),
  entity: z.string(),
  entity_id: z.string().nullable(),
  /** The record before and after the change (secrets such as password hashes are never stored). */
  before: z.unknown(),
  after: z.unknown(),
  request_id: z.string().nullable(),
  created_at: z.string(),
});
export type AuditLog = z.infer<typeof auditLogSchema>;

export const auditFiltersSchema = z.object({
  entities: z.array(z.object({ entity: z.string(), count: z.number().int() })),
  actions: z.array(z.object({ action: z.string(), count: z.number().int() })),
  actors: z.array(z.object({ id: z.number().int(), name: z.string() })),
});
export type AuditFilters = z.infer<typeof auditFiltersSchema>;
