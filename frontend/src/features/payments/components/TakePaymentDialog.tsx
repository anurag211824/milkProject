import type { Customer } from "@milk/shared";
import { useState } from "react";
import { Dialog } from "../../../components/ui/Dialog";
import { CustomerPicker } from "../../customers/components/CustomerPicker";
import { RecordPaymentDialog } from "./RecordPaymentDialog";

/** "Take payment" from the payments page: first who paid, then how much. */
export function TakePaymentDialog({ onDone }: { onDone: (message: string) => void }) {
  const [customer, setCustomer] = useState<Customer | null>(null);
  if (customer) return <RecordPaymentDialog customerId={customer.id} customerName={customer.name} onDone={onDone} />;
  return (
    <Dialog open title="Who paid?" onClose={() => onDone("")}>
      <CustomerPicker onPick={setCustomer} label="Find the customer" />
    </Dialog>
  );
}
