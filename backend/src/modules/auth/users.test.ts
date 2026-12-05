import { describe, expect, it } from "vitest";
import { queryOne } from "../../db/query.js";
import { api, createEmployee, login, tokenFor } from "../../../test/helpers.js";

describe("users access", () => {
  it("lists users with login status for the owner, never exposing password hashes", async () => {
    const token = await tokenFor("owner");
    const response = await api().get("/api/v1/users?limit=5&sortBy=name").set("Authorization", `Bearer ${token}`);
    expect(response.status).toBe(200);
    expect(response.body.pagination).toMatchObject({ page: 1, limit: 5 });
    expect(response.body.data.length).toBeLessThanOrEqual(5);
    expect(JSON.stringify(response.body)).not.toContain("password_hash");
    const helper = await api().get("/api/v1/users?role=helper").set("Authorization", `Bearer ${token}`);
    expect(helper.body.data[0]).toMatchObject({ role: "helper", has_login: false, can_have_login: false });
  });

  it("searches by name, email or phone", async () => {
    const token = await tokenFor("owner");
    const response = await api().get("/api/v1/users?search=pooja").set("Authorization", `Bearer ${token}`);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0]).toMatchObject({ id: 3, role: "accountant", has_login: true });
  });

  it("enforces the role matrix: only the owner manages users (403 for others)", async () => {
    for (const role of ["manager", "accountant", "supervisor", "milker", "delivery_boy", "vet"] as const) {
      const token = await tokenFor(role);
      const response = await api().get("/api/v1/users").set("Authorization", `Bearer ${token}`);
      expect(response.status, role).toBe(403);
    }
  });

  it("rejects a non-numeric id with 400", async () => {
    const token = await tokenFor("owner");
    const response = await api().patch("/api/v1/users/abc/access").set("Authorization", `Bearer ${token}`).send({ enabled: false });
    expect(response.status).toBe(400);
  });

  it("never gives a helper a login", async () => {
    const token = await tokenFor("owner");
    const helper = await createEmployee("helper", { withLogin: false });
    const response = await api()
      .patch(`/api/v1/users/${helper.id}/access`)
      .set("Authorization", `Bearer ${token}`)
      .send({ enabled: true, password: "Helper@2026" });
    expect(response.status).toBe(422);
  });

  it("removes login access: the employee is signed out and cannot sign in", async () => {
    const owner = await tokenFor("owner");
    const person = await createEmployee("supervisor");
    const session = await login(person.email, person.password);
    const response = await api()
      .patch(`/api/v1/users/${person.id}/access`)
      .set("Authorization", `Bearer ${owner}`)
      .send({ enabled: false });
    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ id: person.id, has_login: false });
    expect((await api().get("/api/v1/auth/me").set("Authorization", `Bearer ${session.token}`)).status).toBe(401);
    expect((await api().post("/api/v1/auth/refresh").set("Cookie", session.cookie)).status).toBe(401);
    const audit = await queryOne<{ action: string; actor_id: number }>(
      "SELECT action, actor_id FROM audit_logs WHERE entity = 'employees' AND entity_id = $1 ORDER BY id DESC LIMIT 1",
      [String(person.id)],
    );
    expect(audit).toEqual({ action: "users.access.disable", actor_id: 1 });
  });

  it("gives login access with a password, and blocks an email used by someone else", async () => {
    const owner = await tokenFor("owner");
    const person = await createEmployee("milker", { withLogin: false });
    const taken = await api()
      .patch(`/api/v1/users/${person.id}/access`)
      .set("Authorization", `Bearer ${owner}`)
      .send({ enabled: true, email: "pooja.accounts@example.test", password: "Milk@2026" });
    expect(taken.status).toBe(409);
    const missingPassword = await api()
      .patch(`/api/v1/users/${person.id}/access`)
      .set("Authorization", `Bearer ${owner}`)
      .send({ enabled: true });
    expect(missingPassword.status).toBe(422);
    const given = await api()
      .patch(`/api/v1/users/${person.id}/access`)
      .set("Authorization", `Bearer ${owner}`)
      .send({ enabled: true, password: "Milk@2026" });
    expect(given.status).toBe(200);
    await login(person.email, "Milk@2026");
  });

  it("stops the owner from removing their own login", async () => {
    const owner = await tokenFor("owner");
    const response = await api().patch("/api/v1/users/1/access").set("Authorization", `Bearer ${owner}`).send({ enabled: false });
    expect(response.status).toBe(409);
  });
});
