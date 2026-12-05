import { Decimal } from "decimal.js";

/** Parses a NUMERIC string from Postgres (or a JSON number) into an exact Decimal. */
export function dec(value: string | number | Decimal): Decimal {
  return new Decimal(value);
}

/** Rounds to money precision (2 dp, half-up like Postgres round()) and returns a JSON number. */
export function money(value: string | number | Decimal): number {
  return new Decimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
}

/** Rounds to litre precision (3 dp) and returns a JSON number. */
export function litres(value: string | number | Decimal): number {
  return new Decimal(value).toDecimalPlaces(3, Decimal.ROUND_HALF_UP).toNumber();
}

/** Same as money() but keeps null. */
export function moneyOrNull(value: string | null): number | null {
  return value === null ? null : money(value);
}

/** Exact sum of decimal values. */
export function sum(values: ReadonlyArray<string | number | Decimal>): Decimal {
  return values.reduce<Decimal>((total, value) => total.plus(value), new Decimal(0));
}

/** amount = round(quantity * rate, 2), the same rule as the daily_entries CHECK. */
export function lineAmount(quantity: string | number, rate: string | number): Decimal {
  return new Decimal(quantity).times(rate).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}
