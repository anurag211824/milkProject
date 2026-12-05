import { REPORT_KEYS, REPORTS } from "@milk/shared";
import { describe, expect, it } from "vitest";
import { queryOne } from "../../db/query.js";
import { api, tokenFor } from "../../../test/helpers.js";

const auth = async (role: Parameters<typeof tokenFor>[0] = "owner") => `Bearer ${await tokenFor(role)}`;
const NOVEMBER = "startDate=2026-11-01&endDate=2026-11-29";

const sumColumn = (rows: Record<string, number | string | null>[], key: string) => rows.reduce((t, r) => t + Number(r[key] ?? 0), 0);

describe("reports", () => {
  it("returns every report in the same shape", async () => {
    for (const key of REPORT_KEYS) {
      const extra = key === "customer-ledger" ? "&customer_id=1" : "";
      const response = await api().get(`/api/v1/reports/${key}?${NOVEMBER}${extra}`).set("Authorization", await auth());
      expect(response.status, key).toBe(200);
      const report = response.body.data;
      expect(report).toMatchObject({ report: key, title: REPORTS[key].title });
      expect(report.columns.length, key).toBeGreaterThan(0);
      for (const row of report.rows) for (const column of report.columns) expect(column.key in row || row[column.key] === undefined, key).toBe(true);
    }
  });

  it("keeps money reports from supervisors but shows them farm reports", async () => {
    for (const key of REPORT_KEYS) {
      const extra = key === "customer-ledger" ? "&customer_id=1" : "";
      const response = await api().get(`/api/v1/reports/${key}?${NOVEMBER}${extra}`).set("Authorization", await auth("supervisor"));
      expect(response.status, key).toBe(REPORTS[key].access === "financial" ? 403 : 200);
    }
    const work = await api().get(`/api/v1/reports/employee-performance?${NOVEMBER}`).set("Authorization", await auth("supervisor"));
    expect(work.body.data.columns.some((c: { key: string }) => c.key === "collected")).toBe(false);
    const workOwner = await api().get(`/api/v1/reports/employee-performance?${NOVEMBER}`).set("Authorization", await auth());
    expect(workOwner.body.data.columns.some((c: { key: string }) => c.key === "collected")).toBe(true);
    expect((await api().get("/api/v1/reports/sales").set("Authorization", await auth("milker"))).status).toBe(403);
  });

  it("matches the records: sales, money received and expenses", async () => {
    const sales = (await api().get(`/api/v1/reports/sales?${NOVEMBER}`).set("Authorization", await auth("accountant"))).body.data;
    const db = await queryOne<{ amount: string }>("SELECT COALESCE(sum(amount), 0)::text AS amount FROM daily_entries WHERE status = 'present' AND entry_date BETWEEN '2026-11-01' AND '2026-11-29'");
    expect(sumColumn(sales.rows, "amount")).toBeCloseTo(Number(db?.amount), 2);
    expect(sales.rows).toHaveLength(29);

    const received = (await api().get(`/api/v1/reports/collections?${NOVEMBER}`).set("Authorization", await auth())).body.data;
    expect(sumColumn(received.rows, "total")).toBeCloseTo(received.summary[0].value, 2);

    const spent = (await api().get(`/api/v1/reports/expenses?${NOVEMBER}`).set("Authorization", await auth())).body.data;
    expect(sumColumn(spent.rows, "amount")).toBeCloseTo(spent.summary[0].value, 2);
  });

  it("works out profit as income minus expenses and staff pay", async () => {
    const report = (await api().get("/api/v1/reports/profit-loss?startDate=2026-10-15&endDate=2026-11-29").set("Authorization", await auth())).body.data;
    expect(report.rows.map((r: { month: string }) => r.month)).toEqual(["2026-10", "2026-11"]);
    for (const row of report.rows) expect(row.profit).toBeCloseTo(row.income - row.expenses - row.staff, 2);
    const [income, expenses, staff, profit] = report.summary.map((s: { value: number }) => s.value);
    expect(profit).toBeCloseTo(income - expenses - staff, 2);
  });

  it("uses months for payroll and attendance, and needs a customer for an account", async () => {
    const payroll = (await api().get("/api/v1/reports/payroll?month=2026-10").set("Authorization", await auth("accountant"))).body.data;
    expect(payroll).toMatchObject({ start_date: "2026-10-01", end_date: "2026-10-31" });
    const attendance = (await api().get("/api/v1/reports/attendance?month=2026-10").set("Authorization", await auth("supervisor"))).body.data;
    expect(attendance.rows.length).toBeGreaterThan(0);
    const ledger = await api().get("/api/v1/reports/customer-ledger").set("Authorization", await auth());
    expect(ledger.status).toBe(422);
    expect(ledger.body.errors[0].path).toBe("customer_id");
  });

  it("downloads CSV safely and PDF", async () => {
    await api().post("/api/v1/expenses").set("Authorization", await auth("accountant"))
      .send({ expense_date: "2026-11-27", category: "other", amount: 10, mode: "cash", note: "=HYPERLINK(\"x\")" });
    const csv = await api().get(`/api/v1/reports/export?report=expenses&format=csv&${NOVEMBER}`).set("Authorization", await auth());
    expect(csv.status).toBe(200);
    expect(csv.headers["content-type"]).toMatch(/text\/csv/);
    expect(csv.headers["content-disposition"]).toContain("expenses_2026-11-01_2026-11-29.csv");
    expect(csv.text.charCodeAt(0)).toBe(0xfeff);
    expect(csv.text).toContain("Date,For,Cow,Amount");
    expect(csv.text).toContain("\"'=HYPERLINK(\"\"x\"\")\"");

    const pdf = await api().get(`/api/v1/reports/export?report=daily-milk-production&format=pdf&${NOVEMBER}`).set("Authorization", await auth("supervisor")).responseType("blob");
    expect(pdf.status).toBe(200);
    expect(pdf.headers["content-type"]).toBe("application/pdf");
    expect(Buffer.from(pdf.body as Buffer).subarray(0, 4).toString()).toBe("%PDF");

    expect((await api().get(`/api/v1/reports/export?report=sales&${NOVEMBER}`).set("Authorization", await auth("supervisor"))).status).toBe(403);
  });
});
