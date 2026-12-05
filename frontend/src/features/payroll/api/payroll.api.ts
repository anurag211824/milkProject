import {
  employeePaymentSchema, payrollMonthSchema, pendingSalarySchema,
  type CreateEmployeePaymentInput, type EmployeePayment, type Pagination, type PayrollMonth, type PendingSalary,
} from "@milk/shared";
import { queryOptions } from "@tanstack/react-query";
import { apiGet, apiList, apiSend } from "../../../lib/axios";

export const fetchPending = (month: string): Promise<PendingSalary> =>
  apiGet("/employee-payments/pending-salary", pendingSalarySchema, { params: { month } });

export const fetchPayrollMonth = (month: string): Promise<PayrollMonth> =>
  apiGet("/employee-payments/monthly-summary", payrollMonthSchema, { params: { month } });

export const fetchMonthPayments = (month: string, page: number): Promise<{ rows: EmployeePayment[]; pagination: Pagination }> =>
  apiList("/employee-payments", employeePaymentSchema, { for_month: month, page, limit: 25 });

export const payStaff = (input: CreateEmployeePaymentInput): Promise<EmployeePayment> =>
  apiSend("post", "/employee-payments", input, employeePaymentSchema);

export const payrollKeys = {
  all: ["payroll"] as const,
  pending: (month: string) => ["payroll", "pending", month] as const,
  month: (month: string) => ["payroll", "month", month] as const,
  payments: (month: string, page: number) => ["payroll", "payments", month, page] as const,
};

export const pendingQuery = (month: string) => queryOptions({ queryKey: payrollKeys.pending(month), queryFn: () => fetchPending(month) });
export const payrollMonthQuery = (month: string) => queryOptions({ queryKey: payrollKeys.month(month), queryFn: () => fetchPayrollMonth(month) });
export const monthPaymentsQuery = (month: string, page: number) =>
  queryOptions({ queryKey: payrollKeys.payments(month, page), queryFn: () => fetchMonthPayments(month, page) });
