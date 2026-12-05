import { z } from "zod";
import { ROLES } from "../enums.js";
import { PERMISSIONS } from "../permissions.js";

/** Standard success envelope: { success, message, data }. */
export function envelopeSchema<T extends z.ZodType>(data: T) {
  return z.object({ success: z.literal(true), message: z.string(), data });
}

export const paginationSchema = z.object({
  page: z.number().int(),
  limit: z.number().int(),
  totalItems: z.number().int(),
  totalPages: z.number().int(),
});
export type Pagination = z.infer<typeof paginationSchema>;

/** List envelope: adds pagination. */
export function listEnvelopeSchema<T extends z.ZodType>(item: T) {
  return z.object({
    success: z.literal(true),
    message: z.string(),
    data: z.array(item),
    pagination: paginationSchema,
  });
}

export const fieldErrorSchema = z.object({ path: z.string(), message: z.string() });
export type FieldError = z.infer<typeof fieldErrorSchema>;

export const errorEnvelopeSchema = z.object({
  success: z.literal(false),
  message: z.string(),
  data: z.null(),
  errors: z.array(fieldErrorSchema).optional(),
});

export const metaPermissionsSchema = z.object({
  permissions: z.array(z.enum(PERMISSIONS)),
  roles: z.record(z.enum(ROLES), z.array(z.enum(PERMISSIONS))),
  mine: z.array(z.enum(PERMISSIONS)),
});
export type MetaPermissions = z.infer<typeof metaPermissionsSchema>;
