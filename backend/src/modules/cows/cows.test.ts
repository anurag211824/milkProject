import { describe, expect, it } from "vitest";
import { queryOne } from "../../db/query.js";
import { api, createCow, tokenFor } from "../../../test/helpers.js";

const auth = async (role: Parameters<typeof tokenFor>[0] = "supervisor") => `Bearer ${await tokenFor(role)}`;

describe("cows", () => {
  it("lists the herd (active and dry) with recent averages; sold cows stay on record", async () => {
    const herd = await api().get("/api/v1/cows?group=herd&limit=100").set("Authorization", await auth());
    const names = herd.body.data.map((c: { name: string }) => c.name);
    expect(names).toEqual(expect.arrayContaining(["Gauri", "Lakshmi", "Kamdhenu", "Nandini"]));
    expect(names).not.toContain("Shyama");
    const gauri = herd.body.data.find((c: { name: string }) => c.name === "Gauri");
    expect(gauri.avg_daily_litres).toBeGreaterThan(10);
    const lakshmi = herd.body.data.find((c: { name: string }) => c.name === "Lakshmi");
    expect(lakshmi).toMatchObject({ health_status: "sick", next_checkup: "2026-12-01" });
    const sold = await api().get("/api/v1/cows/5").set("Authorization", await auth());
    expect(sold.body.data).toMatchObject({ name: "Shyama", status: "sold" });
  });

  it("follows the role matrix: supervisors add cows, accountants and milkers cannot edit", async () => {
    const id = await createCow();
    expect((await api().patch(`/api/v1/cows/${id}`).set("Authorization", await auth("accountant")).send({ breed: "Sahiwal" })).status).toBe(403);
    expect((await api().post("/api/v1/cows").set("Authorization", await auth("milker")).send({})).status).toBe(403);
    expect((await api().get("/api/v1/cows").set("Authorization", await auth("milker"))).status).toBe(200);
    const edited = await api().patch(`/api/v1/cows/${id}`).set("Authorization", await auth()).send({ breed: "Sahiwal" });
    expect(edited.body.data.breed).toBe("Sahiwal");
  });

  it("moves between active and dry, but sold and dead are final", async () => {
    const id = await createCow();
    const dry = await api().patch(`/api/v1/cows/${id}/status`).set("Authorization", await auth()).send({ status: "dry" });
    expect(dry.body.data.status).toBe("dry");
    expect((await api().patch(`/api/v1/cows/${id}/status`).set("Authorization", await auth()).send({ status: "sold", note: "Sold at fair" })).status).toBe(200);
    expect((await api().patch(`/api/v1/cows/${id}/status`).set("Authorization", await auth()).send({ status: "active" })).status).toBe(409);
    const audit = await queryOne<{ count: number }>("SELECT count(*)::int AS count FROM audit_logs WHERE entity = 'cows' AND entity_id = $1", [String(id)]);
    expect(audit?.count).toBe(3);
  });

  it("refuses impossible dates", async () => {
    const response = await api().post("/api/v1/cows").set("Authorization", await auth())
      .send({ name: "Odd", breed: "Gir", date_of_birth: "2024-01-01", purchase_date: "2023-01-01", purchase_price: 1 });
    expect(response.status).toBe(422);
  });

  it("counts cows by status", async () => {
    const response = await api().get("/api/v1/cows/status-summary").set("Authorization", await auth("vet"));
    expect(response.body.data.sold).toBeGreaterThanOrEqual(1);
    expect(response.body.data.sick_now).toBeGreaterThanOrEqual(1);
    expect(response.body.data.in_herd).toBe(response.body.data.active + response.body.data.dry);
  });

  it("gives a 12-month production summary whose totals are exact sums", async () => {
    const response = await api().get("/api/v1/cows/4/production-summary?startDate=2026-06-01&endDate=2026-11-30").set("Authorization", await auth());
    const data = response.body.data;
    expect(data.recorded_days).toBeGreaterThan(170);
    expect(data.days.find((d: { date: string }) => d.date === "2026-10-15")).toMatchObject({ litres: 0, no_milk_reason: "Dry period" });
    const row = await queryOne<{ total: string }>(
      "SELECT sum(quantity_liters)::text AS total FROM daily_milk_records WHERE cow_id = 4 AND record_date BETWEEN '2026-06-01' AND '2026-11-30'",
    );
    expect(data.total_litres).toBe(Number(row?.total));
  });
});
