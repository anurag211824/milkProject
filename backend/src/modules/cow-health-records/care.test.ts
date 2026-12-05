import { describe, expect, it } from "vitest";
import { queryOne } from "../../db/query.js";
import { api, createCow, tokenFor } from "../../../test/helpers.js";

const auth = async (role: Parameters<typeof tokenFor>[0]) => `Bearer ${await tokenFor(role)}`;

describe("cow health", () => {
  it("lets the vet record checks (as themselves) but not a milker", async () => {
    const cow = await createCow();
    const body = { cow_id: cow, checked_on: "2026-11-29", health_status: "sick", problem: "Fever", treatment: "Rest", cost: 450.5, next_checkup: "2026-12-02" };
    expect((await api().post("/api/v1/cow-health-records").set("Authorization", await auth("milker")).send(body)).status).toBe(403);
    expect((await api().post("/api/v1/cow-health-records").set("Authorization", await auth("supervisor")).send(body)).status).toBe(403);
    const saved = await api().post("/api/v1/cow-health-records").set("Authorization", await auth("vet")).send(body);
    expect(saved.status).toBe(201);
    expect(saved.body.data).toMatchObject({ vet_id: 6, vet_name: "Dr. Kavita Rao", cost: 450.5 });
    const notVet = await api().post("/api/v1/cow-health-records").set("Authorization", await auth("owner")).send({ ...body, vet_id: 2 });
    expect(notVet.status).toBe(422);
  });

  it("shows sick cows and checkups due (latest check per cow only)", async () => {
    const sick = await api().get("/api/v1/cow-health-records/sick-cows").set("Authorization", await auth("vet"));
    expect(sick.body.data.map((r: { cow_name: string }) => r.cow_name)).toContain("Lakshmi");
    const due = await api().get("/api/v1/cow-health-records/upcoming-checkups?startDate=2026-11-25&endDate=2026-12-31").set("Authorization", await auth("vet"));
    expect(due.body.data.map((r: { cow_name: string }) => r.cow_name)).toEqual(expect.arrayContaining(["Lakshmi", "Gauri"]));

    const cow = await createCow();
    const first = await api().post("/api/v1/cow-health-records").set("Authorization", await auth("vet")).send({ cow_id: cow, checked_on: "2026-11-20", health_status: "sick", next_checkup: "2026-11-22" });
    expect(first.body.data.checkup_overdue).toBe(true);
    await api().post("/api/v1/cow-health-records").set("Authorization", await auth("vet")).send({ cow_id: cow, checked_on: "2026-11-23", health_status: "recovered" });
    const again = await api().get(`/api/v1/cow-health-records/${first.body.data.id}`).set("Authorization", await auth("vet"));
    expect(again.body.data.checkup_overdue).toBe(false);
    const stillSick = await api().get("/api/v1/cow-health-records/sick-cows").set("Authorization", await auth("vet"));
    expect(stillSick.body.data.some((r: { cow_id: number }) => r.cow_id === cow)).toBe(false);
  });
});

describe("cow feed", () => {
  it("records herd and cow feed, refuses sold cows, and audits deletes", async () => {
    const herd = await api().post("/api/v1/cow-feed-records").set("Authorization", await auth("supervisor")).send({ feed_date: "2026-11-29", feed_type: "Green fodder", quantity_kg: 100.25, cost: 1500 });
    expect(herd.body.data).toMatchObject({ cow_id: null, cow_name: null, quantity_kg: 100.25 });
    expect((await api().post("/api/v1/cow-feed-records").set("Authorization", await auth("supervisor")).send({ cow_id: 5, feed_date: "2026-11-29", feed_type: "Hay", quantity_kg: 2 })).status).toBe(409);
    expect((await api().delete(`/api/v1/cow-feed-records/${herd.body.data.id}`).set("Authorization", await auth("supervisor"))).status).toBe(204);
    const audit = await queryOne<{ action: string }>("SELECT action FROM audit_logs WHERE entity = 'cow_feed_records' AND entity_id = $1 ORDER BY id DESC LIMIT 1", [String(herd.body.data.id)]);
    expect(audit?.action).toBe("feed.delete");
  });

  it("summarises feed cost by type and by cow", async () => {
    const summary = await api().get("/api/v1/cow-feed-records/cost-summary?startDate=2026-11-24&endDate=2026-11-25").set("Authorization", await auth("accountant"));
    expect(summary.body.data.total_cost).toBe(2920);
    expect(summary.body.data.by_cow.find((c: { cow_id: number | null }) => c.cow_id === null)).toMatchObject({ cow_name: "Whole herd", cost: 2760 });
    const daily = await api().get("/api/v1/cow-feed-records/daily-summary?startDate=2026-11-24&endDate=2026-11-24").set("Authorization", await auth("accountant"));
    expect(daily.body.data.days[0]).toMatchObject({ quantity_kg: 124, cost: 1960, records: 2 });
  });
});
