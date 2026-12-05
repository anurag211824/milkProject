import { ENUMS, LOGIN_ROLES, PERMISSIONS, ROLE_LABELS, ROLE_PERMISSIONS, ROLES } from "@milk/shared";
import { listMigrationFiles } from "../../db/migrate.js";
import { pool } from "../../db/pool.js";
import { ApiError } from "../../kernel/ApiError.js";
import { ok } from "../../kernel/ApiResponse.js";
import { definePublicRoute, defineRoute, type RouteDefinition } from "../../kernel/defineRoute.js";

export const systemRoutes: RouteDefinition[] = [
  definePublicRoute("get", "/health")
    .describe("Process health check; confirms the API process responds")
    .handle(() => ok("OK", { status: "ok", uptimeSeconds: Math.round(process.uptime()) })),

  definePublicRoute("get", "/ready")
    .describe("Readiness check; verifies Postgres responds and migrations ran")
    .handle(async () => {
      let applied: Set<string>;
      try {
        const result = await pool.query<{ name: string }>("SELECT name FROM schema_migrations");
        applied = new Set(result.rows.map((row) => row.name));
      } catch {
        throw new ApiError(503, "Database is not reachable");
      }
      const pending = listMigrationFiles().filter((name) => !applied.has(name));
      if (pending.length > 0) throw new ApiError(503, `Database needs updating: run "npm run db:migrate" (${pending.join(", ")})`);
      return ok("Ready", { status: "ready", database: "up", migrations: applied.size });
    }),

  defineRoute("get", "/meta/enums", "authenticated")
    .describe("Supported enum values used by forms and validation")
    .handle(() => ok("Enums", ENUMS)),

  defineRoute("get", "/meta/roles", "authenticated")
    .describe("Employee roles available in the system")
    .handle(() =>
      ok(
        "Roles",
        ROLES.map((role) => ({ value: role, label: ROLE_LABELS[role], canLogin: LOGIN_ROLES.some((r) => r === role) })),
      ),
    ),

  defineRoute("get", "/meta/permissions", "authenticated")
    .describe("Permission names and the role matrix, for role-aware navigation")
    .handle(({ user }) => ok("Permissions", { permissions: PERMISSIONS, roles: ROLE_PERMISSIONS, mine: user.permissions })),
];
