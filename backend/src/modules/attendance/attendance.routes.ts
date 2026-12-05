import {
  attendanceQuerySchema, bulkAttendanceSchema, createAttendanceSchema, dayQuerySchema, employeeIdParamsSchema, idParamsSchema,
  monthParamsQuerySchema, updateAttendanceSchema,
} from "@milk/shared";
import { created, list, ok } from "../../kernel/ApiResponse.js";
import { defineRoute, type RouteDefinition } from "../../kernel/defineRoute.js";
import * as attendance from "./attendance.service.js";
import { monthReport } from "./attendanceMonth.js";

const audit = (user: { id: number }, requestId: string) => ({ actorId: user.id, requestId });

export const attendanceRoutes: RouteDefinition[] = [
  defineRoute("get", "/attendance", "attendance:read")
    .describe("List attendance records")
    .query(attendanceQuerySchema)
    .handle(async ({ query }) => {
      const result = await attendance.list(query);
      return list("Attendance", result.rows, result.pagination);
    }),

  defineRoute("post", "/attendance", "attendance:write")
    .describe("Mark attendance for one employee")
    .body(createAttendanceSchema)
    .handle(async ({ body }) => created("Attendance saved", await attendance.create(body))),

  defineRoute("post", "/attendance/bulk", "attendance:write")
    .describe("Mark attendance for many employees (all or nothing)")
    .body(bulkAttendanceSchema)
    .handle(async ({ body }) => {
      const saved = await attendance.createBulk(body);
      return created(`${saved.length} marked`, saved);
    }),

  defineRoute("get", "/attendance/daily-report", "attendance:read")
    .describe("A day's attendance: counts and every expected person with their mark")
    .query(dayQuerySchema)
    .handle(async ({ query }) => ok("Daily attendance", await attendance.day(query.date))),

  defineRoute("get", "/attendance/monthly-report", "attendance:read")
    .describe("A month per person: present, half days, leave, absent, not marked")
    .query(monthParamsQuerySchema)
    .handle(async ({ query }) => ok("Monthly attendance", await monthReport(query.month))),

  defineRoute("get", "/attendance/absentees", "attendance:read")
    .describe("Who is absent, on leave or not marked on a day")
    .query(dayQuerySchema)
    .handle(async ({ query }) => ok("Absentees", await attendance.absentees(query.date))),

  defineRoute("get", "/attendance/employee/:employeeId", "authenticated")
    .describe("Attendance history of an employee (own, or with attendance:read)")
    .params(employeeIdParamsSchema)
    .query(attendanceQuerySchema.omit({ employee_id: true }))
    .handle(async ({ params, query, user }) => {
      attendance.assertCanRead(params.employeeId, user);
      const result = await attendance.list({ ...query, employee_id: params.employeeId });
      return list("Attendance", result.rows, result.pagination);
    }),

  defineRoute("get", "/attendance/:id", "attendance:read")
    .describe("Attendance detail")
    .params(idParamsSchema)
    .handle(async ({ params }) => ok("Attendance", await attendance.get(params.id))),

  defineRoute("patch", "/attendance/:id", "attendance:write")
    .describe("Correct attendance (audited)")
    .params(idParamsSchema)
    .body(updateAttendanceSchema)
    .handle(async ({ params, body, user, req }) => ok("Attendance updated", await attendance.update(params.id, body, audit(user, req.requestId)))),
];
