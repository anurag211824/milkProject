import { messageSchema, type MessageLog, type MessageStatus, type MessageType, type Pagination } from "@milk/shared";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { apiList, apiSend } from "../../../lib/axios";

export interface MessageListParams {
  status?: MessageStatus | undefined;
  type?: MessageType | undefined;
  billId?: number | undefined;
  page: number;
}

export function fetchMessages(params: MessageListParams): Promise<{ rows: MessageLog[]; pagination: Pagination }> {
  return apiList("/messages", messageSchema, { status: params.status, type: params.type, bill_id: params.billId, page: params.page, limit: 25 });
}

export const sendBillMessage = (billId: number): Promise<MessageLog> => apiSend("post", `/messages/bills/${billId}/send`, undefined, messageSchema);
export const sendReminder = (billId: number): Promise<MessageLog> => apiSend("post", `/messages/bills/${billId}/remind`, undefined, messageSchema);
export const sendReceipt = (paymentId: number): Promise<MessageLog> => apiSend("post", `/messages/payments/${paymentId}/receipt`, undefined, messageSchema);
export const retryMessage = (id: number): Promise<MessageLog> => apiSend("post", `/messages/${id}/retry`, undefined, messageSchema);

export const messageKeys = {
  all: ["messages"] as const,
  list: (params: MessageListParams) => ["messages", "list", params] as const,
};

export const messagesQuery = (params: MessageListParams) =>
  queryOptions({ queryKey: messageKeys.list(params), queryFn: () => fetchMessages(params), refetchInterval: 15_000 });

export function messageParamsFrom(searchParams: URLSearchParams): MessageListParams {
  return z
    .object({
      status: z.enum(["pending", "sent", "delivered", "read", "failed"]).optional().catch(undefined),
      type: z.enum(["bill", "reminder", "payment_receipt"]).optional().catch(undefined),
      page: z.coerce.number().int().min(1).catch(1),
    })
    .parse({ status: searchParams.get("status") ?? undefined, type: searchParams.get("type") ?? undefined, page: searchParams.get("page") ?? 1 });
}
