import { describe, expect, it, vi } from "vitest";
import { api, createEmployee, login, refreshCookieFrom, sessionFor } from "../../../test/helpers.js";
import { resetLinkDelivery, type ResetLinkMessage } from "./resetDelivery.js";

describe("authentication", () => {
  it("rejects unauthenticated access to protected routes (401)", async () => {
    for (const path of ["/api/v1/auth/me", "/api/v1/users", "/api/v1/meta/permissions"]) {
      const response = await api().get(path);
      expect(response.status, path).toBe(401);
      expect(response.body).toMatchObject({ success: false, data: null });
    }
    const forged = await api().get("/api/v1/auth/me").set("Authorization", "Bearer not.a.token");
    expect(forged.status).toBe(401);
  });

  it("signs in, sets an httpOnly strict refresh cookie and never returns the refresh token or hash", async () => {
    const response = await api().post("/api/v1/auth/login").send({ email: "Vikram.Owner@example.test ", password: "Owner@123" });
    expect(response.status).toBe(200);
    expect(response.body.data.user).toMatchObject({ id: 1, role: "owner" });
    expect(response.body.data.user.permissions).toContain("users:manage");
    const raw = JSON.stringify(response.body);
    expect(raw).not.toContain("password_hash");
    expect(raw).not.toContain("refreshToken");
    const cookie = String(response.headers["set-cookie"]);
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Strict");
    expect(cookie).toContain("Path=/api/v1/auth");
  });

  it("gives the same answer for a wrong password and an unknown email", async () => {
    const wrong = await api().post("/api/v1/auth/login").send({ email: "vikram.owner@example.test", password: "nope" });
    const unknown = await api().post("/api/v1/auth/login").send({ email: "nobody@example.test", password: "nope" });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.message).toBe(unknown.body.message);
  });

  it("never lets helpers or inactive employees sign in", async () => {
    const helper = await createEmployee("helper");
    const inactive = await createEmployee("supervisor", { isActive: false });
    for (const person of [helper, inactive]) {
      const response = await api().post("/api/v1/auth/login").send({ email: person.email, password: person.password });
      expect(response.status).toBe(401);
    }
  });

  it("returns the current user from /auth/me", async () => {
    const { token } = await sessionFor("supervisor");
    const response = await api().get("/api/v1/auth/me").set("Authorization", `Bearer ${token}`);
    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ id: 2, role: "supervisor", email: "suresh.supervisor@example.test" });
  });

  it("rotates the refresh token, and reusing an old one signs the user out everywhere", async () => {
    const person = await createEmployee("accountant");
    const first = await login(person.email, person.password);
    const refreshed = await api().post("/api/v1/auth/refresh").set("Cookie", first.cookie);
    expect(refreshed.status).toBe(200);
    const second = refreshCookieFrom(refreshed);
    expect(second).not.toBe(first.cookie);

    const reuse = await api().post("/api/v1/auth/refresh").set("Cookie", first.cookie);
    expect(reuse.status).toBe(401);
    const afterTheft = await api().post("/api/v1/auth/refresh").set("Cookie", second);
    expect(afterTheft.status).toBe(401);
  });

  it("logs out by revoking the refresh token", async () => {
    const person = await createEmployee("vet");
    const session = await login(person.email, person.password);
    const out = await api().post("/api/v1/auth/logout").set("Cookie", session.cookie);
    expect(out.status).toBe(200);
    const refreshed = await api().post("/api/v1/auth/refresh").set("Cookie", session.cookie);
    expect(refreshed.status).toBe(401);
  });

  it("changes the password, keeps this session and signs out other sessions", async () => {
    const person = await createEmployee("manager");
    const here = await login(person.email, person.password);
    const elsewhere = await login(person.email, person.password);

    const wrong = await api()
      .patch("/api/v1/auth/change-password")
      .set("Authorization", `Bearer ${here.token}`)
      .send({ currentPassword: "Wrong@1234", newPassword: "Fresh@2026" });
    expect(wrong.status).toBe(422);
    expect(wrong.body.errors).toEqual([{ path: "currentPassword", message: "Current password is incorrect" }]);

    const changed = await api()
      .patch("/api/v1/auth/change-password")
      .set("Authorization", `Bearer ${here.token}`)
      .set("Cookie", here.cookie)
      .send({ currentPassword: person.password, newPassword: "Fresh@2026" });
    expect(changed.status).toBe(200);

    expect((await api().post("/api/v1/auth/refresh").set("Cookie", elsewhere.cookie)).status).toBe(401);
    expect((await api().post("/api/v1/auth/refresh").set("Cookie", here.cookie)).status).toBe(200);
    expect((await api().post("/api/v1/auth/login").send({ email: person.email, password: person.password })).status).toBe(401);
    await login(person.email, "Fresh@2026");
  });

  it("resets a forgotten password with a single-use link", async () => {
    const person = await createEmployee("supervisor");
    const sent: ResetLinkMessage[] = [];
    const spy = vi.spyOn(resetLinkDelivery, "send").mockImplementation((message) => {
      sent.push(message);
    });
    try {
      const unknown = await api().post("/api/v1/auth/forgot-password").send({ email: "ghost@example.test" });
      const known = await api().post("/api/v1/auth/forgot-password").send({ email: person.email });
      expect(unknown.status).toBe(200);
      expect(known.body.message).toBe(unknown.body.message);
      expect(sent).toHaveLength(1);
    } finally {
      spy.mockRestore();
    }
    const token = new URL(sent[0]?.link ?? "http://x").searchParams.get("token") ?? "";
    const reset = await api().post("/api/v1/auth/reset-password").send({ token, newPassword: "Reset@2026" });
    expect(reset.status).toBe(200);
    const again = await api().post("/api/v1/auth/reset-password").send({ token, newPassword: "Other@2026" });
    expect(again.status).toBe(422);
    await login(person.email, "Reset@2026");
  });
});

describe("request validation", () => {
  it("answers malformed JSON with 400", async () => {
    const response = await api().post("/api/v1/auth/login").set("Content-Type", "application/json").send("{ not json");
    expect(response.status).toBe(400);
    expect(response.body).toEqual({ success: false, message: "The request body is not valid JSON", data: null });
  });

  it("rejects unknown and invalid fields with 422 and field errors", async () => {
    const response = await api().post("/api/v1/auth/login").send({ email: "not-an-email", password: "x", admin: true });
    expect(response.status).toBe(422);
    const paths = (response.body.errors as { path: string }[]).map((error) => error.path);
    expect(paths).toEqual(expect.arrayContaining(["email", "(root)"]));
  });
});
