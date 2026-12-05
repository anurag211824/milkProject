import type { MessageLog } from "@milk/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { MessageCircle, RotateCw } from "lucide-react";
import { Link } from "react-router";
import { Button } from "../../../components/ui/Button";
import { DataTable, type Column } from "../../../components/ui/DataTable";
import { EmptyState } from "../../../components/ui/EmptyState";
import { useToast } from "../../../components/ui/toastContext";
import { toApiError } from "../../../lib/apiError";
import { retryMessage } from "../api/messages.api";
import { MessageStatusChip } from "./MessageStatusChip";

const TYPE = { bill: "Bill", reminder: "Reminder", payment_receipt: "Receipt" } as const;
const WHEN = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/** WhatsApp messages with their status; failed ones can be sent again with one tap. */
export function MessagesTable({ rows, canRetry }: { rows: readonly MessageLog[]; canRetry: boolean }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const retry = useMutation({
    mutationFn: retryMessage,
    onSuccess: async (log) => {
      toast.success(log.status === "failed" ? `Still failing: ${log.error_message ?? ""}` : "Sent again");
      await queryClient.invalidateQueries({ queryKey: ["messages"] });
    },
    onError: (error) => toast.error(toApiError(error).message),
  });

  const columns: Column<MessageLog>[] = [
    { key: "when", header: "When", cell: (m) => WHEN.format(new Date(m.created_at)) },
    { key: "who", header: "Customer", primary: true, cell: (m) => <Link to={`/customers/${m.customer_id}`}>{m.customer_name}</Link> },
    { key: "what", header: "Message", cell: (m) => (m.bill_id ? <>{TYPE[m.type]} · <Link to={`/bills/${m.bill_id}`}>{m.bill_number}</Link></> : TYPE[m.type]) },
    { key: "status", header: "Status", cell: (m) => <MessageStatusChip status={m.status} /> },
    {
      key: "retry",
      header: "",
      align: "end",
      cell: (m) =>
        m.status === "failed" ? (
          <span title={m.error_message ?? undefined}>
            {canRetry && (
              <Button variant="secondary" icon={RotateCw} loading={retry.isPending && retry.variables === m.id} onClick={() => retry.mutate(m.id)}>
                Send again
              </Button>
            )}
          </span>
        ) : null,
    },
  ];
  if (rows.length === 0) return <EmptyState icon={MessageCircle} title="No WhatsApp messages yet">Send a bill from its page to see it here.</EmptyState>;
  return <DataTable caption="WhatsApp messages" columns={columns} rows={rows} rowKey={(m) => m.id} />;
}
