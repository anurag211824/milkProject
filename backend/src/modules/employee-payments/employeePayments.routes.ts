import {
  createEmployeePaymentSchema, employeeIdParamsSchema, employeePaymentsQuerySchema, idParamsSchema, monthParamsQuerySchema,
  paymentTypeParamsSchema, updateEmployeePaymentSchema,
} from "@milk/shared";
import { queryOne } from "../../db/query.js";
import { ApiError } from "../../kernel/ApiError.js";
import { created, list, ok } from "../../kernel/ApiResponse.js";
import { defineRoute, type RouteDefinition } from "../../kernel/defineRoute.js";
import * as payments from "./employeePayments.service.js";
import * as payroll from "./payroll.service.js";

const audit = (user: { id: number }, requestId: string) => ({ actorId: user.id, requestId });

export const employeePaymentRoutes: RouteDefinition[] = [
  defineRoute("get", "/employee-payments", "employee-payments:read")
    .describe("List salary, advance and bonus payments")
    .query(employeePaymentsQuerySchema)
    .handle(async ({ query }) => {
      const result = await payments.list(query);
      return list("Staff payments", result.rows, result.pagination);
    }),

  defineRoute("post", "/employee-payments", "employee-payments:write")
    .describe("Record a salary, advance or bonus payment")
    .body(createEmployeePaymentSchema)
    .handle(async ({ body, user, req }) => created("Payment recorded", await payments.create(body, audit(user, req.requestId)))),

  defineRoute("get", "/employee-payments/monthly-summary", "employee-payments:read")
    .describe("Payroll totals for a month by type, mode and person")
    .query(monthParamsQuerySchema)
    .handle(async ({ query }) => ok("Payroll month", await payroll.monthlySummary(query.month))),

  defineRoute("get", "/employee-payments/pending-salary", "employee-payments:read")
    .describe("Salary still to pay per person, prorated by attendance")
    .query(monthParamsQuerySchema)
    .handle(async ({ query }) => ok("Pending salary", await payroll.pending(query.month))),

  defineRoute("get", "/employee-payments/by-type/:type", "employee-payments:read")
    .describe("Salary, advance or bonus payments")
    .params(paymentTypeParamsSchema)
    .query(employeePaymentsQuerySchema.omit({ type: true }))
    .handle(async ({ params, query }) => {
      const result = await payments.list({ ...query, type: params.type });
      return list("Staff payments", result.rows, result.pagination);
    }),

  defineRoute("get", "/employee-payments/employee/:employeeId", "authenticated")
    .describe("Pay history of one employee (own, or with employee-payments:read)")
    .params(employeeIdParamsSchema)
    .query(employeePaymentsQuerySchema.omit({ employee_id: true }))
    .handle(async ({ params, query, user }) => {
      payments.assertCanRead(params.employeeId, user);
      if (!(await queryOne("SELECT id FROM employees WHERE id = $1", [params.employeeId]))) throw ApiError.notFound("Employee not found");
      const result = await payments.list({ ...query, employee_id: params.employeeId });
      return list("Staff payments", result.rows, result.pagination);
    }),

  defineRoute("get", "/employee-payments/:id", "employee-payments:read")
    .describe("Payment details")
    .params(idParamsSchema)
    .handle(async ({ params }) => ok("Staff payment", await payments.get(params.id))),

  defineRoute("patch", "/employee-payments/:id", "employee-payments:write")
    .describe("Correct a payment (audited)")
    .params(idParamsSchema)
    .body(updateEmployeePaymentSchema)
    .handle(async ({ params, body, user, req }) => ok("Payment updated", await payments.update(params.id, body, audit(user, req.requestId)))),
];
