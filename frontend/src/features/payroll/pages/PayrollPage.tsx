import { useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useLoaderData, useSearchParams } from "react-router";
import { PageHeader } from "../../../components/ui/PageHeader";
import { Pagination } from "../../../components/ui/Pagination";
import { StatStrip } from "../../../components/ui/StatStrip";
import { TextInput } from "../../../components/ui/TextInput";
import { useToast } from "../../../components/ui/toastContext";
import { monthLong } from "../../../lib/dates";
import { formatMoney, todayIso } from "../../../lib/format";
import { pageParam, withPage } from "../../../lib/pageParam";
import { monthPaymentsQuery, payrollMonthQuery, pendingQuery } from "../api/payroll.api";
import { PayStaffDialog, type PayTarget } from "../components/PayStaffDialog";
import { PendingSalaryList } from "../components/PendingSalaryList";
import { StaffPaymentsTable } from "../components/StaffPaymentsTable";
import { payrollMonthParam, type payrollLoader } from "../routes";
import "./PayrollPage.css";

export function PayrollPage() {
  const { canWrite } = useLoaderData<typeof payrollLoader>();
  const [searchParams, setSearchParams] = useSearchParams();
  const month = payrollMonthParam(searchParams);
  const { data: pending } = useSuspenseQuery(pendingQuery(month));
  const { data: summary } = useSuspenseQuery(payrollMonthQuery(month));
  const { data: payments } = useSuspenseQuery(monthPaymentsQuery(month, pageParam(searchParams)));
  const [paying, setPaying] = useState<PayTarget | null>(null);
  const toast = useToast();

  function setMonth(value: string) {
    const next = new URLSearchParams(searchParams);
    next.set("month", value);
    next.delete("page");
    setSearchParams(next, { replace: true, preventScrollReset: true });
  }

  return (
    <div className="payroll-page">
      <PageHeader title="Payroll" description="Salary worked out from attendance. Tap Pay to record salary, an advance or a bonus." />
      <label className="payroll-page__month">
        <span>Month</span>
        <TextInput type="month" value={month} max={todayIso().slice(0, 7)} onChange={(event) => event.target.value && setMonth(event.target.value)} />
      </label>
      <StatStrip
        label={`Payroll for ${monthLong(month)}`}
        stats={[
          { label: "Still to pay", value: formatMoney(pending.total_pending), tone: pending.total_pending > 0 ? "accent" : "success" },
          { label: "Salary paid", value: formatMoney(summary.salary), tone: "success" },
          { label: "Advances", value: formatMoney(summary.advance) },
          { label: "Bonuses", value: formatMoney(summary.bonus) },
        ]}
      />
      <section className="payroll-page__section" aria-labelledby="payroll-people">
        <h2 id="payroll-people">{monthLong(month)}, person by person</h2>
        <p className="payroll-page__note">{pending.basis}</p>
        <PendingSalaryList pending={pending} canPay={canWrite} onPay={setPaying} />
      </section>
      <section className="payroll-page__section" aria-labelledby="payroll-paid">
        <h2 id="payroll-paid">Paid for {monthLong(month)}</h2>
        <StaffPaymentsTable rows={payments.rows} empty="Nothing paid for this month yet" />
        <Pagination pagination={payments.pagination} onPageChange={(page) => setSearchParams(withPage(searchParams, page), { preventScrollReset: true })} />
      </section>
      {paying && (
        <PayStaffDialog target={paying} month={month} onDone={(message) => { setPaying(null); if (message) toast.success(message); }} />
      )}
    </div>
  );
}
