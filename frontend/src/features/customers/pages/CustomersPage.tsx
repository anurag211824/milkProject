import type { Customer } from "@milk/shared";
import { useSuspenseQuery } from "@tanstack/react-query";
import { CircleCheck, CircleMinus, Truck, UserPlus, Users, Store } from "lucide-react";
import { Link, useLoaderData, useNavigation, useSearchParams } from "react-router";
import { ButtonLink } from "../../../components/ui/Button";
import { Chip } from "../../../components/ui/Chip";
import { DataTable, type Column } from "../../../components/ui/DataTable";
import { EmptyState } from "../../../components/ui/EmptyState";
import { PageHeader } from "../../../components/ui/PageHeader";
import { Pagination } from "../../../components/ui/Pagination";
import { SearchBox } from "../../../components/ui/SearchBox";
import { SegmentedControl } from "../../../components/ui/SegmentedControl";
import { formatLitres, formatMoney } from "../../../lib/format";
import { customerParamsFrom, customersListQuery } from "../api/customers.queries";
import type { customersLoader } from "../routes";
import "./CustomersPage.css";

function planSummary(customer: Customer): string {
  const plan = customer.active_plan;
  if (!plan) return "No plan today";
  const litres = [plan.morning_qty > 0 ? `${formatLitres(plan.morning_qty)} morning` : "", plan.evening_qty > 0 ? `${formatLitres(plan.evening_qty)} evening` : ""]
    .filter(Boolean)
    .join(" + ");
  return `${litres || "Only sometimes"} · ${formatMoney(plan.price_agreed)}/L`;
}

const COLUMNS: Column<Customer>[] = [
  {
    key: "name",
    header: "Customer",
    primary: true,
    cell: (c) => (
      <Link to={`/customers/${c.id}`} className="customers-page__name" viewTransition>
        <strong>{c.name}</strong>
        <span>{c.address}</span>
      </Link>
    ),
  },
  { key: "phone", header: "WhatsApp", cell: (c) => <span className="num">{c.whatsapp_no}</span> },
  { key: "plan", header: "Milk plan", cell: (c) => planSummary(c) },
  {
    key: "how",
    header: "Gets milk by",
    cell: (c) =>
      c.active_plan ? (c.active_plan.is_home_delivery ? <Chip tone="info" icon={Truck}>Home</Chip> : <Chip icon={Store}>Pickup</Chip>) : "–",
  },
  {
    key: "status",
    header: "Status",
    cell: (c) => (c.is_active ? <Chip tone="success" icon={CircleCheck}>Active</Chip> : <Chip icon={CircleMinus}>Inactive</Chip>),
  },
];

export function CustomersPage() {
  const { canWrite } = useLoaderData<typeof customersLoader>();
  const [searchParams, setSearchParams] = useSearchParams();
  const params = customerParamsFrom(searchParams);
  const { data } = useSuspenseQuery(customersListQuery(params));
  const navigation = useNavigation();

  function setParam(name: string, value: string | undefined) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(name, value);
    else next.delete(name);
    if (name !== "page") next.delete("page");
    setSearchParams(next, { replace: name !== "page", preventScrollReset: name !== "page" });
  }

  return (
    <div className="customers-page">
      <PageHeader
        title="Customers"
        description="Everyone who buys milk. Open a name to see their milk history, plan and payments."
        actions={canWrite && <ButtonLink to="/customers/new" variant="primary" icon={UserPlus}>Add customer</ButtonLink>}
      />
      <div className="customers-page__filters">
        <SearchBox label="Search customers" placeholder="Name, phone or address" value={params.search ?? ""} onSearch={(v) => setParam("search", v)} />
        <SegmentedControl
          label="Status"
          value={params.status}
          options={[{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }, { value: "all", label: "All" }]}
          onChange={(v) => setParam("status", v === "active" ? undefined : v)}
        />
        <SegmentedControl
          label="Gets milk by"
          value={params.delivery ?? "any"}
          options={[{ value: "any", label: "Any" }, { value: "home_delivery", label: "Home" }, { value: "pickup", label: "Pickup" }]}
          onChange={(v) => setParam("delivery", v === "any" ? undefined : v)}
        />
      </div>
      {data.rows.length === 0 ? (
        <EmptyState
          icon={Users}
          title={params.search ? "No customers match" : "No customers yet"}
          action={canWrite && !params.search && <ButtonLink to="/customers/new" variant="primary" icon={UserPlus}>Add the first customer</ButtonLink>}
        >
          {params.search ? "Check the spelling, or search by phone number." : "Add a customer and their milk plan to start the daily register."}
        </EmptyState>
      ) : (
        <DataTable caption="Customers" columns={COLUMNS} rows={data.rows} rowKey={(c) => c.id} busy={navigation.state === "loading"} />
      )}
      <Pagination pagination={data.pagination} onPageChange={(page) => setParam("page", String(page))} />
    </div>
  );
}
