import type { Decimal } from "decimal.js";
import { dec } from "../../kernel/money.js";

export interface AttendanceCounts {
  present: number;
  half_day: number;
  leave: number;
  absent: number;
}

/** Paid days: present 1, paid leave 1, half day 0.5, absent 0 (unmarked days earn nothing). */
export function paidDays(counts: AttendanceCounts): Decimal {
  return dec(counts.present).plus(counts.leave).plus(dec(counts.half_day).times("0.5"));
}

/** Earned so far = monthly salary × paid days ÷ calendar days in the month, rounded to paise. */
export function earnedSalary(monthlySalary: string | number, counts: AttendanceCounts, daysInMonth: number): Decimal {
  if (daysInMonth <= 0) return dec(0);
  return dec(monthlySalary).times(paidDays(counts)).div(daysInMonth).toDecimalPlaces(2);
}

/** Still to pay = earned - salary already paid - advances given for that month (can be negative). */
export function pendingSalary(earned: Decimal, salaryPaid: string | number, advances: string | number): Decimal {
  return earned.minus(salaryPaid).minus(advances);
}
