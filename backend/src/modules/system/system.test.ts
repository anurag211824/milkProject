import { ROLE_PERMISSIONS } from "@milk/shared";
import { describe, expect, it } from "vitest";
import { listMigrationFiles } from "../../db/migrate.js";
import { api, tokenFor } from "../../../test/helpers.js";

describe("system endpoints", () => {
  it("GET /health responds without signing in", async () => {
    const response = await api().get("/api/v1/health");
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ success: true, data: { status: "ok" } });
    expect(response.headers["x-request-id"]).toBeTruthy();
  });

  it("GET /ready reports the database and applied migrations", async () => {
    const response = await api().get("/api/v1/ready");
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ success: true, data: { database: "up", migrations: listMigrationFiles().length } });
  });

  it("GET /meta/enums returns the model enums", async () => {
    const response = await api().get("/api/v1/meta/enums").set("Authorization", `Bearer ${await tokenFor("milker")}`);
    expect(response.status).toBe(200);
    expect(response.body.data.session).toEqual(["morning", "evening"]);
    expect(response.body.data.billStatus).toEqual(["unpaid", "partial", "paid", "cancelled"]);
  });

  it("GET /meta/roles marks helper as unable to log in", async () => {
    const response = await api().get("/api/v1/meta/roles").set("Authorization", `Bearer ${await tokenFor("vet")}`);
    expect(response.body.data).toContainEqual({ value: "helper", label: "Helper", canLogin: false });
    expect(response.body.data).toContainEqual({ value: "owner", label: "Owner", canLogin: true });
  });

  it("GET /meta/permissions returns the matrix and the caller's own permissions", async () => {
    const response = await api().get("/api/v1/meta/permissions").set("Authorization", `Bearer ${await tokenFor("delivery_boy")}`);
    expect(response.body.data.mine).toEqual(["deliveries:own", "payments:own"]);
    expect(response.body.data.roles.manager).not.toContain("users:manage");
  });

  it("answers unknown API routes with a 404 envelope", async () => {
    const response = await api().get("/api/v1/does-not-exist");
    expect(response.status).toBe(404);
    expect(response.body).toEqual({ success: false, message: "Route not found", data: null });
  });
});

describe("permission matrix", () => {
  it("matches the build prompt defaults", () => {
    expect(ROLE_PERMISSIONS.helper).toEqual([]);
    expect(ROLE_PERMISSIONS.manager).toContain("employee-payments:read");
    expect(ROLE_PERMISSIONS.manager).not.toContain("employee-payments:write");
    expect(ROLE_PERMISSIONS.accountant).toContain("payments:reverse");
    expect(ROLE_PERMISSIONS.accountant).not.toContain("bills:cancel");
    expect(ROLE_PERMISSIONS.supervisor).not.toContain("bills:read");
    expect(ROLE_PERMISSIONS.vet).toEqual(["cows:read", "cow-health:read", "cow-health:write"]);
  });
});
