import { z } from "zod";
import { ATTENDANCE_STATUSES, ROLES } from "../enums.js";
import { dateSchema } from "./common.js";

export const employeeProfileSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  phone: z.string(),
  role: z.enum(ROLES),
  is_active: z.boolean(),
  /** The fields below are omitted for viewers with basic access only. */
  email: z.string().nullable().optional(),
  joining_date: z.string().optional(),
  leaving_date: z.string().nullable().optional(),
  monthly_salary: z.number().optional(),
  has_login: z.boolean().optional(),
});
export type EmployeeProfile = z.infer<typeof employeeProfileSchema>;

export const attendanceRangeQuerySchema = z
  .object({ startDate: dateSchema.optional(), endDate: dateSchema.optional() })
  .strict();
export type AttendanceRangeQuery = z.infer<typeof attendanceRangeQuerySchema>;

const statusCounts = z.object({
  present: z.number().int(),
  half_day: z.number().int(),
  leave: z.number().int(),
  absent: z.number().int(),
});

export const attendanceHistorySchema = z.object({
  employee_id: z.number().int(),
  start_date: z.string(),
  end_date: z.string(),
  days: z.array(z.object({ date: z.string(), status: z.enum(ATTENDANCE_STATUSES), note: z.string().nullable() })),
  totals: statusCounts.extend({ marked_days: z.number().int(), attendance_rate: z.number() }),
  months: z.array(statusCounts.extend({ month: z.string() })),
});
export type AttendanceHistory = z.infer<typeof attendanceHistorySchema>;
