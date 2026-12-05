import {
  billPreviewResultSchema, billSchema, billsSummarySchema, entrySchema, paymentSchema,
  type Bill, type BillPreview, type BillPreviewInput, type BillsSummary, type Entry, type GenerateBillInput, type Pagination, type Payment,
} from "@milk/shared";
import { z } from "zod";
import { apiGet, apiList, apiSend, http } from "../../../lib/axios";

export type BillState = "open" | "overdue" | "paid" | "cancelled" | "all";

export interface BillListParams {
  state: BillState;
  search?: string | undefined;
  page: number;
}

export function fetchBills(params: BillListParams): Promise<{ rows: Bill[]; pagination: Pagination }> {
  return apiList("/bills", billSchema, {
    bill_status: params.state === "all" ? undefined : params.state,
    search: params.search,
    page: params.page,
    limit: 25,
  });
}

export const fetchOpenBillsOf = async (customerId: number): Promise<Bill[]> =>
  (await apiList("/bills", billSchema, { customer_id: customerId, bill_status: "open", limit: 5 })).rows;

export const fetchBill = (id: number): Promise<Bill> => apiGet(`/bills/${id}`, billSchema);
export const fetchBillEntries = (id: number): Promise<Entry[]> => apiGet(`/bills/${id}/entries`, z.array(entrySchema));
export const fetchBillPayments = (id: number): Promise<Payment[]> => apiGet(`/bills/${id}/payments`, z.array(paymentSchema));
export const fetchBillsSummary = (): Promise<BillsSummary> => apiGet("/bills/summary", billsSummarySchema);

export const previewBill = (input: BillPreviewInput): Promise<BillPreview> => apiSend("post", "/bills/preview", input, billPreviewResultSchema);
export const generateBill = (input: GenerateBillInput): Promise<Bill> => apiSend("post", "/bills/generate", input, billSchema);
export const cancelBill = (id: number, reason: string): Promise<Bill> => apiSend("post", `/bills/${id}/cancel`, { reason }, billSchema);

/** Opens the bill PDF in a new tab (the request carries the sign-in token, so a plain link cannot). */
export async function openBillPdf(id: number, fileName: string): Promise<void> {
  const response = await http.get<unknown>(`/bills/${id}/receipt`, { responseType: "blob" });
  if (!(response.data instanceof Blob)) throw new Error("The PDF could not be loaded");
  const url = URL.createObjectURL(response.data);
  // A blob: URL is same-origin and short-lived; if pop-ups are blocked, download instead.
  const opened = window.open(url, "_blank");
  if (!opened) {
    const link = document.createElement("a");
    link.href = url;
    link.download = `${fileName}.pdf`;
    link.click();
  }
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
