import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { cleanUpExpired } from "../db/maintenance.js";
import { query, queryOne } from "../db/query.js";
import { api, tokenFor } from "../../test/helpers.js";

const auth = async (role: Parameters<typeof tokenFor>[0] = "accountant") => `Bearer ${await tokenFor(role)}`;
const expense = (note: string, extra: Record<string, unknown> = {}) => ({ expense_date: "2026-11-20", category: "transport", amount: 75, mode: "cash", note, ...extra });
const countNotes = async (note: string) => (await queryOne<{ count: number }>("SELECT count(*)::int AS count FROM expenses WHERE note = $1", [note]))?.count ?? 0;

describe("idempotency keys", () => {
  it("saves once and replays the same answer when a request is retried", async () => {
    const key = `test-${randomUUID()}`;
    const note = `Idempotent ${key}`;
    const first = await api().post("/api/v1/expenses").set("Authorization", await auth()).set("Idempotency-Key", key).send(expense(note));
    expect(first.status).toBe(201);
    const again = await api().post("/api/v1/expenses").set("Authorization", await auth()).set("Idempotency-Key", key).send(expense(note));
    expect(again.status).toBe(201);
    expect(again.headers["idempotent-replayed"]).toBe("true");
    expect(again.body).toEqual(first.body);
    expect(await countNotes(note)).toBe(1);
  });

  it("refuses the same key for a different request, and bad keys", async () => {
    const key = `test-${randomUUID()}`;
    await api().post("/api/v1/expenses").set("Authorization", await auth()).set("Idempotency-Key", key).send(expense(`A ${key}`));
    const other = await api().post("/api/v1/expenses").set("Authorization", await auth()).set("Idempotency-Key", key).send(expense(`B ${key}`));
    expect(other.status).toBe(422);
    expect((await api().post("/api/v1/expenses").set("Authorization", await auth()).set("Idempotency-Key", "short").send(expense("x"))).status).toBe(400);
  });

  it("does not keep failures, so the corrected request can use the same key", async () => {
    const key = `test-${randomUUID()}`;
    const note = `Retry ${key}`;
    const failed = await api().post("/api/v1/expenses").set("Authorization", await auth()).set("Idempotency-Key", key).send(expense(note, { cow_id: 999999 }));
    expect(failed.status).toBe(422);
    const fixed = await api().post("/api/v1/expenses").set("Authorization", await auth()).set("Idempotency-Key", key).send(expense(note));
    expect(fixed.status).toBe(201);
    expect(fixed.headers["idempotent-replayed"]).toBeUndefined();
  });

  it("says 'still saving' while the first request is running, and keeps keys per person", async () => {
    const key = `test-${randomUUID()}`;
    const body = expense(`Busy ${key}`);
    await api().post("/api/v1/expenses").set("Authorization", await auth()).set("Idempotency-Key", key).send(body);
    await query("UPDATE idempotency_keys SET response_status = 0 WHERE scope = 'user:3' AND key = $1", [key]);
    expect((await api().post("/api/v1/expenses").set("Authorization", await auth()).set("Idempotency-Key", key).send(body)).status).toBe(409);
    const owner = await api().post("/api/v1/expenses").set("Authorization", await auth("owner")).set("Idempotency-Key", key).send(expense(`Owner ${key}`));
    expect(owner.status).toBe(201);
  });
});

describe("activity log", () => {
  it("shows the owner who changed what, with filters", async () => {
    const note = `Audited ${randomUUID()}`;
    const created = await api().post("/api/v1/expenses").set("Authorization", await auth()).send(expense(note));
    const logs = await api().get(`/api/v1/audit-logs?entity=expenses&entity_id=${created.body.data.id}`).set("Authorization", await auth("owner"));
    expect(logs.status).toBe(200);
    expect(logs.body.data[0]).toMatchObject({ action: "expenses.create", actor_id: 3, actor_name: "Pooja Verma" });
    expect(logs.body.data[0].after).toMatchObject({ note });
    const one = await api().get(`/api/v1/audit-logs/${logs.body.data[0].id}`).set("Authorization", await auth("owner"));
    expect(one.body.data.entity).toBe("expenses");
    const filters = await api().get("/api/v1/audit-logs/filters").set("Authorization", await auth("owner"));
    expect(filters.body.data.entities.some((e: { entity: string }) => e.entity === "expenses")).toBe(true);
  });

  it("is for the owner only and checks dates", async () => {
    expect((await api().get("/api/v1/audit-logs").set("Authorization", await auth("manager"))).status).toBe(403);
    expect((await api().get("/api/v1/audit-logs?startDate=2026-11-30&endDate=2026-11-01").set("Authorization", await auth("owner"))).status).toBe(422);
    const today = await api().get("/api/v1/audit-logs?startDate=2026-01-01&endDate=2099-12-31&limit=5").set("Authorization", await auth("owner"));
    expect(today.body.data.length).toBeGreaterThan(0);
  });
});

describe("hardening", () => {
  it("cleans up expired tokens and old idempotency keys", async () => {
    await query("INSERT INTO idempotency_keys (scope, key, request_hash, response_status, response_body, created_at) VALUES ('user:1', $1, 'x', 201, '{}', now() - interval '2 days')", [`old-${randomUUID()}`]);
    await query(
      "INSERT INTO refresh_tokens (employee_id, token_hash, expires_at) VALUES (1, $1, now() - interval '10 days')",
      [randomUUID().replaceAll("-", "").padEnd(64, "0")],
    );
    const result = await cleanUpExpired();
    expect(result.idempotencyKeys).toBeGreaterThanOrEqual(1);
    expect(result.refreshTokens).toBeGreaterThanOrEqual(1);
  });

  it("sends security headers and rate-limit information", async () => {
    const response = await api().get("/api/v1/health");
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["x-powered-by"]).toBeUndefined();
    expect(response.headers["ratelimit-policy"]).toBeDefined();
  });

  it("has the report indexes", async () => {
    const rows = await query<{ indexname: string }>("SELECT indexname FROM pg_indexes WHERE indexname IN ('ix_payments_paid_on', 'ix_attendance_date', 'ix_idempotency_created')");
    expect(rows).toHaveLength(3);
  });
});
