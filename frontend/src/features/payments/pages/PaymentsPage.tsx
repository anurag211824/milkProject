import { useSuspenseQuery } from "@tanstack/react-query";
import { IndianRupee } from "lucide-react";
import { useState } from "react";
import { useLoaderData, useSearchParams } from "react-router";
import { Button } from "../../../components/ui/Button";
import { LinkTabs } from "../../../components/ui/LinkTabs";
import { PageHeader } from "../../../components/ui/PageHeader";
import { Pagination } from "../../../components/ui/Pagination";
import { SegmentedControl } from "../../../components/ui/SegmentedControl";
import { StatStrip } from "../../../components/ui/StatStrip";
import { useToast } from "../../../components/ui/toastContext";
import { formatMoney } from "../../../lib/format";
import type { PaymentsTab } from "../api/payments.api";
import { dailyReportQuery, paymentParamsFrom, paymentsListQuery, paymentSummaryQuery } from "../api/payments.queries";
import { PaymentsTable } from "../components/PaymentsTable";
import { TakePaymentDialog } from "../components/TakePaymentDialog";
import type { paymentsLoader } from "../routes";
import "./PaymentsPage.css";

export function PaymentsPage() {
  const { tab, seesAll, canRecord, canReverse } = useLoaderData<typeof paymentsLoader>();
  const [taking, setTaking] = useState(false);
  const toast = useToast();

  return (
    <div className="payments-page">
      <PageHeader
        title={seesAll ? "Payments" : "Money I collected"}
        description={seesAll ? "Money received from customers. Advances are used up by the customer's next bill." : "Payments you recorded on your rounds."}
        actions={canRecord && <Button icon={IndianRupee} onClick={() => setTaking(true)}>Take payment</Button>}
      />
      {seesAll && <MonthStrip />}
      {seesAll && (
        <LinkTabs<PaymentsTab>
          label="Payment lists"
          current={tab}
          tabs={[{ value: "all", label: "All payments" }, { value: "advances", label: "Advances" }, { value: "today", label: "Today" }]}
        />
      )}
      {tab === "today" ? <TodayReport canReverse={canReverse} /> : <PaymentList tab={tab} canReverse={canReverse} />}
      {taking && (
        <TakePaymentDialog
          onDone={(message) => {
            setTaking(false);
            if (message) toast.success(message);
          }}
        />
      )}
    </div>
  );
}

function MonthStrip() {
  const { data } = useSuspenseQuery(paymentSummaryQuery());
  return (
    <StatStrip
      label="This month"
      stats={[
        { label: "This month", value: formatMoney(data.totals.total), tone: "success" },
        { label: "Cash", value: formatMoney(data.totals.cash) },
        { label: "UPI", value: formatMoney(data.totals.upi) },
        { label: "Bank", value: formatMoney(data.totals.bank) },
      ]}
    />
  );
}

function TodayReport({ canReverse }: { canReverse: boolean }) {
  const { data } = useSuspenseQuery(dailyReportQuery());
  return (
    <>
      <StatStrip
        label="Today"
        stats={[
          { label: "Cash in hand today", value: formatMoney(data.totals.cash), tone: "accent" },
          { label: "UPI", value: formatMoney(data.totals.upi) },
          { label: "Bank", value: formatMoney(data.totals.bank) },
          { label: `Total (${data.totals.count})`, value: formatMoney(data.totals.total), tone: "success" },
        ]}
      />
      <PaymentsTable rows={data.payments} canReverse={canReverse} empty="No money received today yet" />
    </>
  );
}

function PaymentList({ tab, canReverse }: { tab: PaymentsTab; canReverse: boolean }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const params = { ...paymentParamsFrom(searchParams), tab };
  const { data } = useSuspenseQuery(paymentsListQuery(params));
  const set = (name: string, value: string | undefined) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(name, value);
    else next.delete(name);
    if (name !== "page") next.delete("page");
    setSearchParams(next, { replace: true, preventScrollReset: true });
  };
  return (
    <>
      <SegmentedControl
        label="Paid by"
        value={params.mode ?? "any"}
        options={[{ value: "any", label: "Any" }, { value: "cash", label: "Cash" }, { value: "upi", label: "UPI" }, { value: "bank", label: "Bank" }]}
        onChange={(value) => set("mode", value === "any" ? undefined : value)}
      />
      <PaymentsTable rows={data.rows} canReverse={canReverse} empty={tab === "advances" ? "No advances waiting" : "No payments yet"} />
      <Pagination pagination={data.pagination} onPageChange={(page) => set("page", String(page))} />
    </>
  );
}
