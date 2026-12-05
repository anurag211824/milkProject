import { describe, expect, it } from "vitest";
import { todayInBusinessTz } from "../../kernel/dates.js";
import { api, createCow, tokenFor } from "../../../test/helpers.js";

const auth = async (role: Parameters<typeof tokenFor>[0] = "supervisor") => `Bearer ${await tokenFor(role)}`;
const save = async (body: object, role: Parameters<typeof tokenFor>[0] = "supervisor") =>
  api().post("/api/v1/milk-records").set("Authorization", await auth(role)).send(body);

describe("milk records", () => {
  it("builds the milking sheet with each cow's last litres pre-filled (dry cows 0, sold cows left out)", async () => {
    const response = await api().get("/api/v1/milk-records/sheet?date=2026-11-30&session=morning").set("Authorization", await auth("milker"));
    const rows = response.body.data.rows;
    const gauri = rows.find((r: { cow_name: string }) => r.cow_name === "Gauri");
    expect(gauri.suggested_qty).toBeGreaterThan(0);
    expect(rows.find((r: { cow_name: string }) => r.cow_name === "Nandini").suggested_qty).toBe(0);
    expect(rows.some((r: { cow_name: string }) => r.cow_name === "Shyama")).toBe(false);
  });

  it("needs a reason for no milk, blocks duplicates and sold cows, and keeps litres exact", async () => {
    const cow = await createCow();
    const today = todayInBusinessTz();
    expect((await save({ cow_id: cow, record_date: today, session: "morning", quantity_liters: 0 })).status).toBe(422);
    const ok = await save({ cow_id: cow, record_date: today, session: "morning", quantity_liters: 8.125 });
    expect(ok.status).toBe(201);
    expect(ok.body.data.quantity_liters).toBe(8.125);
    expect((await save({ cow_id: cow, record_date: today, session: "morning", quantity_liters: 1 })).status).toBe(409);
    expect((await save({ cow_id: 5, record_date: today, session: "morning", quantity_liters: 1 })).status).toBe(409);
    expect((await save({ cow_id: cow, record_date: "2099-01-01", session: "evening", quantity_liters: 1 })).status).toBe(422);
  });

  it("lets a milker record and fix only their own records of today, and never delete", async () => {
    const cow = await createCow();
    const today = todayInBusinessTz();
    const mine = await save({ cow_id: cow, record_date: today, session: "evening", quantity_liters: 7 }, "milker");
    expect(mine.body.data).toMatchObject({ recorded_by: 5, recorded_by_name: "Mohan Lal" });
    const fixed = await api().patch(`/api/v1/milk-records/${mine.body.data.id}`).set("Authorization", await auth("milker")).send({ quantity_liters: 7.5 });
    expect(fixed.body.data.quantity_liters).toBe(7.5);
    expect((await api().delete(`/api/v1/milk-records/${mine.body.data.id}`).set("Authorization", await auth("milker"))).status).toBe(403);

    const other = await save({ cow_id: cow, record_date: "2026-11-29", session: "evening", quantity_liters: 6 });
    expect((await api().patch(`/api/v1/milk-records/${other.body.data.id}`).set("Authorization", await auth("milker")).send({ quantity_liters: 1 })).status).toBe(404);
    const list = await api().get("/api/v1/milk-records?limit=100").set("Authorization", await auth("milker"));
    expect(list.body.data.every((r: { recorded_by: number }) => r.recorded_by === 5)).toBe(true);
    expect((await api().delete(`/api/v1/milk-records/${other.body.data.id}`).set("Authorization", await auth())).status).toBe(204);
  });

  it("saves a whole session all-or-nothing", async () => {
    const a = await createCow();
    const b = await createCow();
    const day = "2026-11-28";
    const bad = await api().post("/api/v1/milk-records/bulk").set("Authorization", await auth()).send({ records: [
      { cow_id: a, record_date: day, session: "morning", quantity_liters: 9 },
      { cow_id: 5, record_date: day, session: "morning", quantity_liters: 4 },
    ] });
    expect(bad.status).toBe(422);
    expect(bad.body.errors[0].path).toBe("records.1.cow_id");
    const good = await api().post("/api/v1/milk-records/bulk").set("Authorization", await auth()).send({ records: [
      { cow_id: a, record_date: day, session: "morning", quantity_liters: 9 },
      { cow_id: b, record_date: day, session: "morning", quantity_liters: 0, no_milk_reason: "Calf fed" },
    ] });
    expect(good.status).toBe(201);
    expect(good.body.data[1]).toMatchObject({ quantity_liters: 0, no_milk_reason: "Calf fed" });
  });

  it("reports daily and monthly totals, and keeps sold cows in the ranking for past months", async () => {
    const daily = await api().get("/api/v1/milk-records/daily-summary?date=2026-11-24").set("Authorization", await auth("accountant"));
    expect(daily.body.data.morning).toMatchObject({ litres: 24.5, cows: 3, no_milk: 1 });
    const month = await api().get("/api/v1/milk-records/monthly-summary?month=2026-07").set("Authorization", await auth());
    expect(month.body.data.days).toHaveLength(31);
    const ranking = await api().get("/api/v1/milk-records/cow-ranking?startDate=2026-06-01&endDate=2026-08-31").set("Authorization", await auth());
    expect(ranking.body.data.cows.map((c: { cow_name: string }) => c.cow_name)).toContain("Shyama");
    expect(ranking.body.data.cows[0]).toMatchObject({ rank: 1, cow_name: "Kamdhenu" });
    const noMilk = await api().get("/api/v1/milk-records/no-milk?cow_id=4&limit=5").set("Authorization", await auth());
    expect(noMilk.body.data[0].no_milk_reason).toBe("Dry period");
  });
});
