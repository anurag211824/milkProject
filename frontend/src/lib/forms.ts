import type { z } from "zod";
import { toApiError } from "./apiError";

/** What a route action returns on failure: a message and errors keyed by field name. */
export interface FormFailure {
  ok: false;
  message: string;
  fieldErrors: Record<string, string>;
}

export interface FormSuccess<T = null> {
  ok: true;
  message: string;
  data: T;
}

export type FormResult<T = null> = FormFailure | FormSuccess<T>;

/** Reads string fields from FormData into a plain object (empty strings become undefined). */
export function formValues(formData: FormData, names: readonly string[]): Record<string, string | undefined> {
  const values: Record<string, string | undefined> = {};
  for (const name of names) {
    const value = formData.get(name);
    values[name] = typeof value === "string" && value.trim() !== "" ? value : undefined;
  }
  return values;
}

/** Validates input with a shared Zod schema, returning field errors the form can show. */
export function validate<S extends z.ZodType>(schema: S, input: unknown): { data: z.output<S> } | FormFailure {
  const result = schema.safeParse(input);
  if (result.success) return { data: result.data };
  const fieldErrors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = issue.path.map(String).join(".") || "form";
    fieldErrors[key] ??= issue.message;
  }
  return { ok: false, message: "Please correct the highlighted fields", fieldErrors };
}

/** Turns an API error into a form failure (422 field errors land on their fields). */
export function failureFrom(error: unknown): FormFailure {
  const apiError = toApiError(error);
  return { ok: false, message: apiError.message, fieldErrors: { ...apiError.fieldErrors } };
}

export function isFailure<T>(result: FormResult<T> | { data: unknown } | undefined): result is FormFailure {
  return result !== undefined && "ok" in result && !result.ok;
}

/** A number field from FormData; empty or non-numeric becomes undefined so the schema reports it. */
export function numberValue(formData: FormData, name: string): number | undefined {
  const raw = formData.get(name);
  if (typeof raw !== "string" || raw.trim() === "") return undefined;
  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
}

/** A trimmed text field from FormData, or undefined when blank. */
export function textValue(formData: FormData, name: string): string | undefined {
  const raw = formData.get(name);
  return typeof raw === "string" && raw.trim() !== "" ? raw : undefined;
}
