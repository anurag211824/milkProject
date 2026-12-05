import {
  attendanceRangeQuerySchema, createEmployeeSchema, deliveriesQuerySchema, employeePaymentsQuerySchema, employeesQuerySchema,
  employeeStatusSchema, idParamsSchema, ROLES, updateEmployeeSchema,
} from "@milk/shared";
import { z } from "zod";
import { queryOne } from "../../db/query.js";
import { ApiError } from "../../kernel/ApiError.js";
import { created, list, ok } from "../../kernel/ApiResponse.js";
import { defineRoute, type RouteDefinition } from "../../kernel/defineRoute.js";
import * as deliveries from "../deliveries/deliveries.service.js";
import * as payments from "../employee-payments/employeePayments.service.js";
import * as manage from "./employees.manage.js";
import * as employees from "./employees.service.js";

const roleParamsSchema = z.object({ role: z.enum(ROLES) }).strict();
const audit = (user: { id: number }, requestId: string) => ({ actorId: user.id, requestId });

export const employeeRoutes: RouteDefinition[] = [
  defineRoute("get", "/employees", ["employees:read", "employees:read-basic"])
    .describe("List staff with this month's attendance rate (full details need employees:read)")
    .query(employeesQuerySchema)
    .handle(async ({ query, user }) => {
      const result = await manage.list(query, user);
      return list("Employees", result.rows, result.pagination);
    }),

  defineRoute("post", "/employees", "employees:write")
    .describe("Add a staff member (only the owner adds owners or managers)")
    .body(createEmployeeSchema)
    .handle(async ({ body, user, req }) => created("Employee added", await manage.create(body, user, audit(user, req.requestId)))),

  defineRoute("get", "/employees/role/:role", ["employees:read", "employees:read-basic"])
    .describe("List active employees with a role (name, phone, role)")
    .params(roleParamsSchema)
    .handle(async ({ params }) => ok("Employees", await employees.byRole(params.role))),

  defineRoute("get", "/employees/:id", "authenticated")
    .describe("Employee profile (own profile, or with employees:read / read-basic)")
    .params(idParamsSchema)
    .handle(async ({ params, user }) => ok("Employee", await employees.profile(params.id, user))),

  defineRoute("patch", "/employees/:id", "employees:write")
    .describe("Edit a staff member (audited)")
    .params(idParamsSchema)
    .body(updateEmployeeSchema)
    .handle(async ({ params, body, user, req }) => ok("Employee updated", await manage.update(params.id, body, user, audit(user, req.requestId)))),

  defineRoute("patch", "/employees/:id/status", "employees:write")
    .describe("Mark a staff member as left (signs them out) or rejoined")
    .params(idParamsSchema)
    .body(employeeStatusSchema)
    .handle(async ({ params, body, user, req }) => ok("Status updated", await manage.setStatus(params.id, body, user, audit(user, req.requestId)))),

  defineRoute("get", "/employees/:id/attendance", "authenticated")
    .describe("Attendance day by day with totals and months (own, or with attendance:read)")
    .params(idParamsSchema)
    .query(attendanceRangeQuerySchema)
    .handle(async ({ params, query, user }) =>
      ok("Attendance", await employees.attendance(params.id, user, query.startDate, query.endDate)),
    ),

  defineRoute("get", "/employees/:id/payments", "authenticated")
    .describe("Salary, advances and bonuses paid (own, or with employee-payments:read)")
    .params(idParamsSchema)
    .query(employeePaymentsQuerySchema.omit({ employee_id: true }))
    .handle(async ({ params, query, user }) => {
      payments.assertCanRead(params.id, user);
      if (!(await queryOne("SELECT id FROM employees WHERE id = $1", [params.id]))) throw ApiError.notFound("Employee not found");
      const result = await payments.list({ ...query, employee_id: params.id });
      return list("Staff payments", result.rows, result.pagination);
    }),

  defineRoute("get", "/employees/:id/deliveries", ["deliveries:read", "deliveries:write", "deliveries:own"])
    .describe("Deliveries completed by an employee (delivery staff see only their own)")
    .params(idParamsSchema)
    .query(deliveriesQuerySchema)
    .handle(async ({ params, query, user }) => {
      const result = await deliveries.forEmployee(params.id, query, user);
      return list("Delivery history", result.rows, result.pagination);
    }),
];
