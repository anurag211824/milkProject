import { describe, expect, it } from "vitest";
import { earnedSalary, paidDays, pendingSalary } from "./payrollCalculator.js";

const counts = (present: number, half_day = 0, leave = 0, absent = 0) => ({ present, half_day, leave, absent });

describe("payroll calculator", () => {
  it("counts present and paid leave as full days and half days as half", () => {
    expect(paidDays(counts(20, 3, 2, 4)).toNumber()).toBe(23.5);
    expect(paidDays(counts(0, 0, 0, 30)).toNumber()).toBe(0);
  });

  it("prorates the monthly salary by calendar days, rounded to paise", () => {
    expect(earnedSalary(9000, counts(30), 30).toNumber()).toBe(9000);
    expect(earnedSalary("10000", counts(20, 1, 1, 1), 30).toNumber()).toBe(7166.67);
    expect(earnedSalary(12400, counts(15), 31).toNumber()).toBe(6000);
    expect(earnedSalary(5000, counts(10), 0).toNumber()).toBe(0);
  });

  it("subtracts salary paid and advances; an advance larger than earnings goes negative", () => {
    const earned = earnedSalary(10000, counts(15), 30);
    expect(pendingSalary(earned, "3000", 1000).toNumber()).toBe(1000);
    expect(pendingSalary(earned, 0, "6000").toNumber()).toBe(-1000);
  });
});
