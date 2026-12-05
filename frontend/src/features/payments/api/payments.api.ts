import {
  dailyPaymentReportSchema, paymentSchema, paymentSummarySchema,
  type CreatePaymentInput, type DailyPaymentReport, type Pagination, type Payment, type PaymentSummary,
} from "@milk/shared";
import { apiGet, apiList, apiSend } from "../../../lib/axios";

export type PaymentsTab = "all" | "advances" | "today";

export interface PaymentListParams {
  tab: PaymentsTab;
  mode?: "cash" | "upi" | "bank" | undefined;
  page: number;
}

export function fetchPayments(params: PaymentListParams): Promise<{ rows: Payment[]; pagination: Pagination }> {
  const url = params.tab === "advances" ? "/payments/unallocated" : "/payments";
  return apiList(url, paymentSchema, { mode: params.mode, page: params.page, limit: 25 });
}

export const fetchDailyReport = (date?: string): Promise<DailyPaymentReport> =>
  apiGet("/payments/daily-report", dailyPaymentReportSchema, { params: { date } });

export const fetchPaymentSummary = (): Promise<PaymentSummary> => apiGet("/payments/summary", paymentSummarySchema);

export const recordPayment = (input: CreatePaymentInput): Promise<Payment> => apiSend("post", "/payments", input, paymentSchema);

export const reversePayment = (id: number, reason: string): Promise<Payment> =>
  apiSend("post", `/payments/${id}/reverse`, { reason }, paymentSchema);
