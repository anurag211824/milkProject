import {
  attendanceHistorySchema, deliverySchema, employeeListItemSchema, employeePaymentSchema, employeeProfileSchema,
  type AttendanceHistory, type CreateEmployeeInput, type Delivery, type EmployeeListItem, type EmployeePayment, type EmployeeProfile,
  type EmployeeStatusInput, type Pagination, type Role, type UpdateEmployeeInput,
} from "@milk/shared";
import { z } from "zod";
import { apiGet, apiList, apiSend } from "../../../lib/axios";

type Paged<T> = Promise<{ rows: T[]; pagination: Pagination }>;

export function fetchEmployee(id: number): Promise<EmployeeProfile> {
  return apiGet(`/employees/${id}`, employeeProfileSchema);
}

/** Attendance for the last 12 months (server default) or a chosen range. */
export function fetchAttendance(id: number, range: { startDate?: string; endDate?: string } = {}): Promise<AttendanceHistory> {
  return apiGet(`/employees/${id}/attendance`, attendanceHistorySchema, { params: range });
}

export function fetchEmployeesByRole(role: Role): Promise<EmployeeProfile[]> {
  return apiGet(`/employees/role/${role}`, z.array(employeeProfileSchema));
}

export type StaffGroup = "working" | "left" | "all";

export function fetchEmployees(group: StaffGroup, search: string | undefined, page: number): Paged<EmployeeListItem> {
  return apiList("/employees", employeeListItemSchema, {
    is_active: group === "all" ? undefined : group === "working",
    search,
    page,
    limit: 25,
  });
}

export const fetchEmployeePayments = (id: number, page: number): Paged<EmployeePayment> =>
  apiList(`/employees/${id}/payments`, employeePaymentSchema, { page, limit: 20 });

export const fetchEmployeeDeliveries = (id: number, page: number): Paged<Delivery> =>
  apiList(`/employees/${id}/deliveries`, deliverySchema, { page, limit: 25 });

export const createEmployee = (input: CreateEmployeeInput): Promise<EmployeeProfile> =>
  apiSend("post", "/employees", input, employeeProfileSchema);

export const updateEmployee = (id: number, input: UpdateEmployeeInput): Promise<EmployeeProfile> =>
  apiSend("patch", `/employees/${id}`, input, employeeProfileSchema);

export const setEmployeeStatus = (id: number, input: EmployeeStatusInput): Promise<EmployeeProfile> =>
  apiSend("patch", `/employees/${id}/status`, input, employeeProfileSchema);
