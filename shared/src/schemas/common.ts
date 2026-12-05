import { z } from "zod";

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** True when the string is a real calendar date written as YYYY-MM-DD. */
export function isCalendarDate(value: string): boolean {
  const match = DATE_PATTERN.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return false;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return day <= daysInMonth;
}

/** Number of decimal places written in a plain decimal number, or null for exponent notation. */
export function decimalPlaces(value: number): number | null {
  const text = String(value);
  if (/e/i.test(text)) return null;
  const dot = text.indexOf(".");
  return dot === -1 ? 0 : text.length - dot - 1;
}

export const idSchema = z.coerce.number().int().positive();
export const idParamsSchema = z.object({ id: idSchema }).strict();

export const dateSchema = z
  .string()
  .trim()
  .refine(isCalendarDate, { message: "Must be a real date in YYYY-MM-DD format" });

function decimalNumber(maxPlaces: number, label: string) {
  return z
    .number({ message: `${label} must be a number` })
    .finite()
    .refine((value) => {
      const places = decimalPlaces(value);
      return places !== null && places <= maxPlaces;
    }, { message: `${label} can have at most ${maxPlaces} decimal places` });
}

/** Money in rupees: non-negative, up to 2 decimal places. */
export const moneySchema = decimalNumber(2, "Amount").nonnegative().max(10_000_000);
export const positiveMoneySchema = decimalNumber(2, "Amount").positive().max(10_000_000);

/** Litres: non-negative, up to 3 decimal places. */
export const litresSchema = decimalNumber(3, "Quantity").nonnegative().max(10_000);

/** Kilograms (feed): positive, up to 2 decimal places. */
export const kilogramsSchema = decimalNumber(2, "Quantity").positive().max(100_000);

/**
 * Indian mobile number. Accepts spaces, dashes, a +91 or 91 prefix,
 * and normalises to the 10-digit number.
 */
export const indianMobileSchema = z
  .string()
  .trim()
  .transform((raw) => {
    const compact = raw.replace(/[\s-]/g, "");
    if (compact.startsWith("+91")) return compact.slice(3);
    if (compact.length === 12 && compact.startsWith("91")) return compact.slice(2);
    return compact;
  })
  .pipe(z.string().regex(/^[6-9][0-9]{9}$/, { message: "Enter a valid 10-digit Indian mobile number" }));

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email({ message: "Enter a valid email address" }));

/** A required, trimmed text value with a length limit. */
export function textSchema(label: string, max: number) {
  return z.string({ message: `Enter ${label}` }).trim().min(1, `Enter ${label}`).max(max, `${label} is too long`);
}

/** "true"/"false" in a query string. */
export const queryBoolean = z.enum(["true", "false"]).transform((value) => value === "true");

/** page/limit/order shared by every list endpoint (spread into a query object). */
export const listQueryShape = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  order: z.enum(["asc", "desc"]).default("asc"),
};

export const paginationQuerySchema = z.object(listQueryShape);

export const dateRangeQuerySchema = z.object({
  startDate: dateSchema.optional(),
  endDate: dateSchema.optional(),
});
