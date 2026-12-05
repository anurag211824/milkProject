import type { Entry } from "@milk/shared";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { Link, useLoaderData, useSearchParams } from "react-router";
import { Alert } from "../../../components/ui/Alert";
import { ButtonLink } from "../../../components/ui/Button";
import { Chip } from "../../../components/ui/Chip";
import { DataTable, type Column } from "../../../components/ui/DataTable";
import { formatDate, formatLitres, formatMoney } from "../../../lib/format";
import { messagesQuery } from "../../messages/api/messages.api";
import { MessagesTable } from "../../messages/components/MessagesTable";
import { PaymentsTable } from "../../payments/components/PaymentsTable";
import { billEntriesQuery, billPaymentsQuery, billQuery } from "../api/bills.queries";
import { BillActions } from "../components/BillActions";
import { BillAmounts } from "../components/BillAmounts";
import { BillStatusChip } from "../components/BillStatusChip";
import type { billLoader } from "../routes";
import "./BillPage.css";

const ENTRY_COLUMNS: Column<Entry>[] = [
  { key: "date", header: "Day", primary: true, cell: (e) => `${formatDate(e.entry_date)} · ${e.session === "morning" ? "Morning" : "Evening"}` },
  { key: "litres", header: "Litres", align: "end", cell: (e) => (e.status === "absent" ? <Chip tone="danger">Absent</Chip> : <span className="num">{formatLitres(e.milk_quantity)}</span>) },
  { key: "rate", header: "Rate", align: "end", cell: (e) => <span className="num">{formatMoney(e.rate_at_time)}</span> },
  { key: "amount", header: "Amount", align: "end", cell: (e) => <span className="num">{formatMoney(e.amount)}</span> },
  { key: "delivered", header: "Delivered", cell: (e) => (e.delivered_at ? "Yes" : e.fulfillment_mode === "pickup" ? "Pickup" : "–") },
];

export function BillPage() {
  const { id, canPay, canMessage, canCancel, canReverse } = useLoaderData<typeof billLoader>();
  const { data: bill } = useSuspenseQuery(billQuery(id));
  const { data: entries } = useSuspenseQuery(billEntriesQuery(id));
  const { data: payments } = useSuspenseQuery(billPaymentsQuery(id));
  const messages = useQuery({ ...messagesQuery({ billId: id, page: 1 }), enabled: canMessage });
  const [searchParams] = useSearchParams();

  return (
    <div className="bill-page">
      <ButtonLink to="/bills" variant="ghost" icon={ArrowLeft} className="bill-page__back">Bills</ButtonLink>
      {searchParams.get("created") && <Alert tone="success" title="Bill created.">Send it to the customer on WhatsApp, or print the PDF.</Alert>}
      <header className="bill-page__header">
        <div>
          <p className="bill-page__number num">{bill.bill_number}</p>
          <h1><Link to={`/customers/${bill.customer_id}`}>{bill.customer_name}</Link></h1>
          <p className="bill-page__period">{formatDate(bill.start_date)} to {formatDate(bill.end_date)}</p>
        </div>
        <BillStatusChip bill={bill} />
      </header>
      <BillActions bill={bill} canPay={canPay} canMessage={canMessage} canCancel={canCancel} />
      {bill.is_superseded && <Alert tone="info" title="This balance was carried into the customer's next bill. Take payment on the latest bill." />}
      <BillAmounts bill={bill} />
      <section className="bill-page__section" aria-labelledby="bill-payments">
        <h2 id="bill-payments">Payments</h2>
        <PaymentsTable rows={payments} canReverse={canReverse && !bill.is_superseded} showCustomer={false} empty="Nothing paid yet" />
      </section>
      <section className="bill-page__section" aria-labelledby="bill-days">
        <h2 id="bill-days">Milk on this bill</h2>
        <DataTable caption="Milk entries on this bill" columns={ENTRY_COLUMNS} rows={entries} rowKey={(e) => e.id} />
      </section>
      {canMessage && messages.data && (
        <section className="bill-page__section" aria-labelledby="bill-messages">
          <h2 id="bill-messages">WhatsApp</h2>
          <MessagesTable rows={messages.data.rows} canRetry={canMessage} />
        </section>
      )}
    </div>
  );
}
