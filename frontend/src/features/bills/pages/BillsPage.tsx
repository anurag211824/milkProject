import type { Bill } from "@milk/shared";
import { useSuspenseQuery } from "@tanstack/react-query";
import { FilePlus2, Receipt } from "lucide-react";
import { Link, useLoaderData, useNavigation, useSearchParams } from "react-router";
import { ButtonLink } from "../../../components/ui/Button";
import { DataTable, type Column } from "../../../components/ui/DataTable";
import { EmptyState } from "../../../components/ui/EmptyState";
import { PageHeader } from "../../../components/ui/PageHeader";
import { Pagination } from "../../../components/ui/Pagination";
import { SearchBox } from "../../../components/ui/SearchBox";
import { SegmentedControl } from "../../../components/ui/SegmentedControl";
import { StatStrip } from "../../../components/ui/StatStrip";
import { formatDate, formatMoney } from "../../../lib/format";
import type { BillState } from "../api/bills.api";
import { billParamsFrom, billsListQuery, billsSummaryQuery } from "../api/bills.queries";
import { BillStatusChip } from "../components/BillStatusChip";
import type { billsLoader } from "../routes";
import "./BillsPage.css";

const COLUMNS: Column<Bill>[] = [
  {
    key: "who",
    header: "Customer",
    primary: true,
    cell: (b) => (
      <Link to={`/bills/${b.id}`} className="bills-page__who" viewTransition>
        <strong>{b.customer_name}</strong>
        <span className="num">{b.bill_number}</span>
      </Link>
    ),
  },
  { key: "period", header: "Period", cell: (b) => `${formatDate(b.start_date)} – ${formatDate(b.end_date)}` },
  { key: "total", header: "Total", align: "end", cell: (b) => <span className="num">{formatMoney(b.total_charge)}</span> },
  { key: "due", header: "Still due", align: "end", cell: (b) => <strong className="num">{formatMoney(b.outstanding)}</strong> },
  { key: "date", header: "Due by", cell: (b) => formatDate(b.due_date) },
  { key: "status", header: "Status", cell: (b) => <BillStatusChip bill={b} /> },
];

const STATES = [
  { value: "open", label: "To collect" },
  { value: "overdue", label: "Overdue" },
  { value: "paid", label: "Paid" },
  { value: "all", label: "All" },
] as const;

export function BillsPage() {
  const { canWrite } = useLoaderData<typeof billsLoader>();
  const [searchParams, setSearchParams] = useSearchParams();
  const params = billParamsFrom(searchParams);
  const { data } = useSuspenseQuery(billsListQuery(params));
  const { data: summary } = useSuspenseQuery(billsSummaryQuery());
  const navigation = useNavigation();

  function setParam(name: string, value: string | undefined) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(name, value);
    else next.delete(name);
    if (name !== "page") next.delete("page");
    setSearchParams(next, { replace: name !== "page", preventScrollReset: name !== "page" });
  }

  return (
    <div className="bills-page">
      <PageHeader
        title="Bills"
        description="Who owes how much. Open a bill to take a payment, send it on WhatsApp, or print it."
        actions={canWrite && <ButtonLink to="/bills/new" variant="primary" icon={FilePlus2}>Make a bill</ButtonLink>}
      />
      <StatStrip
        label="Money owed"
        stats={[
          { label: "To collect now", value: formatMoney(summary.outstanding_now), tone: "accent" },
          { label: `Overdue (${summary.overdue_count})`, value: formatMoney(summary.overdue_now), tone: summary.overdue_now > 0 ? "danger" : "default" },
          { label: "Billed this month", value: formatMoney(summary.billed) },
          { label: "Paid on this month's bills", value: formatMoney(summary.collected_on_bills), tone: "success" },
        ]}
      />
      <div className="bills-page__filters">
        <SegmentedControl<BillState | "cancelled">
          label="Show"
          value={params.state}
          options={STATES}
          onChange={(value) => setParam("state", value === "open" ? undefined : value)}
        />
        <SearchBox label="Search bills" placeholder="Customer or bill number" value={params.search ?? ""} onSearch={(v) => setParam("search", v)} />
      </div>
      {data.rows.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title={params.state === "overdue" ? "Nothing overdue" : params.state === "open" ? "Nothing to collect" : "No bills found"}
          action={canWrite && <ButtonLink to="/bills/new" variant="primary" icon={FilePlus2}>Make a bill</ButtonLink>}
        >
          {params.state === "open" ? "Every bill is paid. Well done." : "Try another filter."}
        </EmptyState>
      ) : (
        <DataTable caption="Bills" columns={COLUMNS} rows={data.rows} rowKey={(b) => b.id} busy={navigation.state === "loading"} />
      )}
      <Pagination pagination={data.pagination} onPageChange={(page) => setParam("page", String(page))} />
    </div>
  );
}
