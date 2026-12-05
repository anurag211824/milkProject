import type { Role } from "@milk/shared";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { pageParam } from "../../../lib/pageParam";
import {
  fetchAttendance, fetchEmployee, fetchEmployeeDeliveries, fetchEmployeePayments, fetchEmployees, fetchEmployeesByRole, type StaffGroup,
} from "./staff.api";

export const staffKeys = {
  all: ["staff"] as const,
  list: (group: StaffGroup, search: string, page: number) => ["staff", "list", group, search, page] as const,
  profile: (id: number) => ["staff", "profile", id] as const,
  attendance: (id: number) => ["staff", "attendance", id] as const,
  payments: (id: number) => ["staff", "payments", id] as const,
  deliveries: (id: number) => ["staff", "deliveries", id] as const,
  byRole: (role: Role) => ["staff", "role", role] as const,
};

export const employeesQuery = (group: StaffGroup, search: string, page: number) =>
  queryOptions({ queryKey: staffKeys.list(group, search, page), queryFn: () => fetchEmployees(group, search || undefined, page) });

export const employeeQuery = (id: number) => queryOptions({ queryKey: staffKeys.profile(id), queryFn: () => fetchEmployee(id) });

export const attendanceQuery = (id: number) =>
  queryOptions({ queryKey: staffKeys.attendance(id), queryFn: () => fetchAttendance(id), staleTime: 5 * 60_000 });

export const employeePaymentsQuery = (id: number, page: number) =>
  queryOptions({ queryKey: [...staffKeys.payments(id), page], queryFn: () => fetchEmployeePayments(id, page) });

export const employeeDeliveriesQuery = (id: number, page: number) =>
  queryOptions({ queryKey: [...staffKeys.deliveries(id), page], queryFn: () => fetchEmployeeDeliveries(id, page) });

export const employeesByRoleQuery = (role: Role) =>
  queryOptions({ queryKey: staffKeys.byRole(role), queryFn: () => fetchEmployeesByRole(role), staleTime: 5 * 60_000 });

export const STAFF_TABS = ["attendance", "pay", "deliveries"] as const;
export type StaffTab = (typeof STAFF_TABS)[number];

export function staffListParams(searchParams: URLSearchParams): { group: StaffGroup; search: string; page: number } {
  return {
    ...z
      .object({ group: z.enum(["working", "left", "all"]).catch("working"), search: z.string().max(100).catch("") })
      .parse({ group: searchParams.get("group") ?? "working", search: searchParams.get("search") ?? "" }),
    page: pageParam(searchParams),
  };
}

export function staffTabFrom(searchParams: URLSearchParams): StaffTab {
  return z.enum(STAFF_TABS).catch("attendance").parse(searchParams.get("tab") ?? "attendance");
}
