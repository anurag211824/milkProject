import type { Bill } from "@milk/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Ban, BellRing, FileDown, IndianRupee, MessageCircle } from "lucide-react";
import { useState } from "react";
import { Button } from "../../../components/ui/Button";
import { useToast } from "../../../components/ui/toastContext";
import { toApiError } from "../../../lib/apiError";
import { sendBillMessage, sendReminder } from "../../messages/api/messages.api";
import { RecordPaymentDialog } from "../../payments/components/RecordPaymentDialog";
import { openBillPdf } from "../api/bills.api";
import { CancelBillDialog } from "./CancelBillDialog";
import "./BillActions.css";

/** The few things people do with a bill, as big buttons. Buttons that cannot work are not shown. */
export function BillActions({ bill, canPay, canMessage, canCancel }: { bill: Bill; canPay: boolean; canMessage: boolean; canCancel: boolean }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState<"pay" | "cancel" | null>(null);
  const isOpen = (bill.bill_status === "unpaid" || bill.bill_status === "partial") && !bill.is_superseded;

  const message = useMutation({
    mutationFn: (kind: "send" | "remind") => (kind === "send" ? sendBillMessage(bill.id) : sendReminder(bill.id)),
    onSuccess: async (log) => {
      toast.success(log.status === "failed" ? `Not sent: ${log.error_message ?? "WhatsApp failed"}` : `Sent to ${log.phone} on WhatsApp`);
      await queryClient.invalidateQueries({ queryKey: ["messages"] });
    },
    onError: (error) => toast.error(toApiError(error).message),
  });
  const pdf = useMutation({
    mutationFn: () => openBillPdf(bill.id, bill.bill_number),
    onError: (error) => toast.error(toApiError(error).message),
  });

  function done(text: string) {
    setOpen(null);
    if (text) toast.success(text);
  }

  return (
    <div className="bill-actions">
      {canPay && isOpen && (
        <Button size="lg" icon={IndianRupee} onClick={() => setOpen("pay")}>Take payment</Button>
      )}
      {canMessage && bill.bill_status !== "cancelled" && (
        <Button variant="secondary" icon={MessageCircle} loading={message.isPending && message.variables === "send"} onClick={() => message.mutate("send")}>
          Send on WhatsApp
        </Button>
      )}
      {canMessage && isOpen && (
        <Button variant="secondary" icon={BellRing} loading={message.isPending && message.variables === "remind"} onClick={() => message.mutate("remind")}>
          Send reminder
        </Button>
      )}
      <Button variant="secondary" icon={FileDown} loading={pdf.isPending} onClick={() => pdf.mutate()}>PDF</Button>
      {canCancel && bill.bill_status !== "cancelled" && (
        <Button variant="ghost" icon={Ban} onClick={() => setOpen("cancel")}>Cancel bill</Button>
      )}
      {open === "pay" && <RecordPaymentDialog customerId={bill.customer_id} customerName={bill.customer_name} bill={bill} onDone={done} />}
      {open === "cancel" && <CancelBillDialog bill={bill} onDone={done} />}
    </div>
  );
}
