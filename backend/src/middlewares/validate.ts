import type { FieldError } from "@milk/shared";
import type { z } from "zod";
import { ApiError } from "../kernel/ApiError.js";

export type InputKind = "params" | "query" | "body";

export function toFieldErrors(error: z.ZodError): FieldError[] {
  return error.issues.map((issue) => ({
    path: issue.path.map(String).join(".") || "(root)",
    message: issue.code === "unrecognized_keys" ? `Unknown field(s): ${issue.keys.join(", ")}` : issue.message,
  }));
}

/**
 * Parses request input with a Zod schema. Bad URL params are 400 (malformed request);
 * bad query or body values are 422 with field errors.
 */
export function parseWith<S extends z.ZodType>(schema: S, value: unknown, kind: InputKind): z.output<S> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const errors = toFieldErrors(result.error);
  if (kind === "params") throw ApiError.badRequest("The address (URL) contains an invalid value", errors);
  throw ApiError.unprocessable("Please correct the highlighted fields", errors);
}
