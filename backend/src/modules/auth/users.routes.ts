import { idParamsSchema, userAccessSchema, usersQuerySchema } from "@milk/shared";
import { defineRoute, type RouteDefinition } from "../../kernel/defineRoute.js";
import { list, ok } from "../../kernel/ApiResponse.js";
import * as users from "./users.service.js";

export const userRoutes: RouteDefinition[] = [
  defineRoute("get", "/users", "users:manage")
    .describe("List employees and whether each can log in (owner only)")
    .query(usersQuerySchema)
    .handle(async ({ query }) => {
      const result = await users.list(query);
      return list("Users", result.rows, result.pagination);
    }),

  defineRoute("patch", "/users/:id/access", "users:manage")
    .describe("Enable or disable an employee's login account (owner only)")
    .params(idParamsSchema)
    .body(userAccessSchema)
    .handle(async ({ params, body, user, req }) => {
      const updated = await users.updateAccess(user, params.id, body, { actorId: user.id, requestId: req.requestId });
      return ok(body.enabled ? "Login access given" : "Login access removed", updated);
    }),
];
