import { dateSchema, indianMobileSchema, litresSchema, moneySchema } from "@milk/shared";
import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { errorHandler } from "../middlewares/errorHandler.js";
import { addDays, daysInclusive, endOfMonth, todayInBusinessTz } from "./dates.js";
import type { RouteDefinition } from "./defineRoute.js";
import { sortRoutes } from "./mountRoutes.js";
import { lineAmount, money, sum } from "./money.js";
import { buildPagination, SqlFilter } from "./pagination.js";
import { likePattern } from "./sql.js";

describe("dates", () => {
  it("uses the business time zone for today, not the server clock", () => {
    expect(todayInBusinessTz(new Date("2026-11-30T19:00:00Z"), "Asia/Kolkata")).toBe("2026-12-01");
    expect(todayInBusinessTz(new Date("2026-11-30T18:00:00Z"), "Asia/Kolkata")).toBe("2026-11-30");
  });

  it("does calendar arithmetic across month and leap-year boundaries", () => {
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
    expect(endOfMonth("2026-02-10")).toBe("2026-02-28");
    expect(daysInclusive("2026-11-01", "2026-11-30")).toBe(30);
  });
});

describe("money", () => {
  it("is exact where float math is not", () => {
    expect(0.1 + 0.2).not.toBe(0.3);
    expect(sum(["0.10", "0.20"]).toNumber()).toBe(0.3);
    expect(lineAmount("1.255", "65").toNumber()).toBe(81.58);
    expect(lineAmount(0.5, 66).toNumber()).toBe(33);
    expect(money("455.005")).toBe(455.01);
  });
});

describe("shared validation", () => {
  it("normalises Indian mobile numbers", () => {
    expect(indianMobileSchema.parse("+91 98765-43210")).toBe("9876543210");
    expect(indianMobileSchema.parse("919876543210")).toBe("9876543210");
    expect(indianMobileSchema.safeParse("5876543210").success).toBe(false);
  });

  it("accepts only real calendar dates and limited decimals", () => {
    expect(dateSchema.safeParse("2028-02-29").success).toBe(true);
    expect(dateSchema.safeParse("2026-02-29").success).toBe(false);
    expect(dateSchema.safeParse("2026-11-31").success).toBe(false);
    expect(moneySchema.safeParse(10.25).success).toBe(true);
    expect(moneySchema.safeParse(10.255).success).toBe(false);
    expect(litresSchema.safeParse(1.255).success).toBe(true);
    expect(litresSchema.safeParse(1.2555).success).toBe(false);
  });
});

describe("pagination and SQL helpers", () => {
  it("builds pagination and numbered parameters", () => {
    expect(buildPagination({ page: 2, limit: 20 }, 86)).toEqual({ page: 2, limit: 20, totalItems: 86, totalPages: 5 });
    const filter = new SqlFilter().add("a = ?", 1).add("(b ILIKE ? OR c ILIKE ?)", "%x%");
    expect(filter.where()).toBe("WHERE a = $1 AND (b ILIKE $2 OR c ILIKE $2)");
    expect(filter.param(20)).toBe("$3");
    expect(likePattern("50%_off")).toBe("%50\\%\\_off%");
  });

  it("orders static routes before :param routes", () => {
    const route = (path: string): RouteDefinition => ({ method: "get", path, access: "public", summary: "", handlers: [] });
    const sorted = sortRoutes([route("/bills/:id"), route("/bills/outstanding"), route("/bills/customer/:customerId")]);
    expect(sorted.map((r) => r.path)).toEqual(["/bills/outstanding", "/bills/customer/:customerId", "/bills/:id"]);
  });
});

describe("error handler", () => {
  it("never leaks SQL, stack traces or secrets", async () => {
    const app = express();
    app.get("/boom", () => {
      throw new Error("SELECT password_hash FROM employees WHERE secret = 'abc'");
    });
    app.use(errorHandler);
    const response = await request(app).get("/boom");
    expect(response.status).toBe(500);
    expect(response.body).toEqual({ success: false, message: "Something went wrong on our side. Please try again.", data: null });
    expect(JSON.stringify(response.body)).not.toMatch(/SELECT|password|stack/i);
  });
});
