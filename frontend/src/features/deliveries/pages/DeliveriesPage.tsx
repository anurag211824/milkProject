import type { Delivery, Session } from "@milk/shared";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { PackageCheck, SearchX } from "lucide-react";
import { useState } from "react";
import { useLoaderData, useSearchParams } from "react-router";
import { useCan } from "../../../app/usePermissions";
import { useToast } from "../../../components/ui/toastContext";
import { RecordPaymentDialog } from "../../payments/components/RecordPaymentDialog";
import { Alert } from "../../../components/ui/Alert";
import { EmptyState } from "../../../components/ui/EmptyState";
import { PageHeader } from "../../../components/ui/PageHeader";
import { Pagination } from "../../../components/ui/Pagination";
import { SearchBox } from "../../../components/ui/SearchBox";
import { SegmentedControl } from "../../../components/ui/SegmentedControl";
import { Select } from "../../../components/ui/Select";
import { StatStrip } from "../../../components/ui/StatStrip";
import { formatLitres, formatLongDate, todayIso } from "../../../lib/format";
import { useClientList } from "../../../lib/useClientList";
import { employeesByRoleQuery } from "../../staff/api/staff.queries";
import { dayListQuery, deliverySummaryQuery } from "../api/deliveries.queries";
import { useDeliveryMutations } from "../api/useDeliveryMutations";
import { DeliveryCard } from "../components/DeliveryCard";
import type { deliveriesLoader } from "../routes";
import "./DeliveriesPage.css";

const DELIVERER_KEY = "milk.deliverer";

function rememberedDeliverer(): string {
  try {
    return localStorage.getItem(DELIVERER_KEY) ?? "";
  } catch {
    return "";
  }
}

/** Today's round: pending stops first, one big button each. Pickups are confirmed at the dairy. */
export function DeliveriesPage() {
  const loader = useLoaderData<typeof deliveriesLoader>();
  const { tab, date, session } = loader;
  const [searchParams, setSearchParams] = useSearchParams();
  const listKey = dayListQuery(tab, date, session);
  const { data: rows } = useSuspenseQuery(listKey);
  const { data: summary } = useSuspenseQuery(deliverySummaryQuery(date));
  const deliveryBoys = useQuery({ ...employeesByRoleQuery("delivery_boy"), enabled: loader.choosesDeliverer });
  const [deliverer, setDeliverer] = useState(rememberedDeliverer);
  const { deliver, collect } = useDeliveryMutations(listKey.queryKey);
  const can = useCan();
  const toast = useToast();
  const [paying, setPaying] = useState<Delivery | null>(null);
  const canTakeMoney = can("payments:write", "payments:own");
  const list = useClientList(rows, (row) => `${row.customer_name} ${row.whatsapp_no} ${row.address}`);

  function setParam(name: string, value: string) {
    const next = new URLSearchParams(searchParams);
    next.set(name, value);
    setSearchParams(next, { replace: true, preventScrollReset: true });
  }

  const sessions: Session[] = session === "all" ? ["morning", "evening"] : [session];
  const mode = tab === "home" ? summary.home_delivery : summary.pickup;
  const pending = sessions.reduce((n, s) => n + mode[s].pending, 0);
  const done = sessions.reduce((n, s) => n + mode[s].done, 0);
  const litresLeft = sessions.reduce((n, s) => n + mode[s].litres_pending, 0);
  const needsDeliverer = loader.choosesDeliverer && tab === "home" && !deliverer;

  function act(entryId: number) {
    if (tab === "pickup") collect.mutate({ entryId });
    else deliver.mutate({ entryId, deliveredBy: loader.choosesDeliverer ? Number(deliverer) : undefined });
  }

  return (
    <div className="deliveries-page">
      <PageHeader
        title={tab === "home" ? "Deliveries" : "Pickups"}
        description={date === todayIso() ? "Today" : formatLongDate(date)}
      />
      <div className="deliveries-page__filters">
        {loader.canPickups && (
          <SegmentedControl
            label="Show"
            value={tab}
            options={[{ value: "home", label: "Home deliveries" }, { value: "pickup", label: "Pickups at dairy" }]}
            onChange={(value) => setParam("tab", value)}
          />
        )}
        <SegmentedControl
          label="Session"
          value={session}
          options={[{ value: "morning", label: "Morning" }, { value: "evening", label: "Evening" }, { value: "all", label: "Both" }]}
          onChange={(value) => setParam("session", value)}
        />
        {loader.canPickDate && (
          <input
            type="date"
            className="ui-input deliveries-page__date"
            value={date}
            max={todayIso()}
            aria-label="Day"
            onChange={(event) => event.target.value && setParam("date", event.target.value)}
          />
        )}
      </div>
      {loader.choosesDeliverer && tab === "home" && (
        <label className="deliveries-page__deliverer">
          <span>Delivered by</span>
          <Select
            value={deliverer}
            placeholder="Choose the delivery person"
            options={(deliveryBoys.data ?? []).map((person) => ({ value: String(person.id), label: person.name }))}
            onChange={(event) => {
              setDeliverer(event.target.value);
              try {
                localStorage.setItem(DELIVERER_KEY, event.target.value);
              } catch {
                // Remembering the choice is only a convenience.
              }
            }}
          />
        </label>
      )}
      <StatStrip
        label="Progress"
        stats={[
          { label: tab === "home" ? "To deliver" : "Waiting", value: String(pending), tone: pending > 0 ? "accent" : "default" },
          { label: "Done", value: String(done), tone: "success" },
          { label: "Litres left", value: formatLitres(litresLeft) },
        ]}
      />
      {needsDeliverer && <Alert tone="info" title="Choose who delivered first, then tap Delivered." />}
      {rows.length > 0 && <SearchBox label="Find a customer" placeholder="Name, phone or address" value={list.search} onSearch={list.setSearch} />}
      {rows.length === 0 ? (
        <EmptyState icon={PackageCheck} title={tab === "home" ? "No home deliveries" : "No pickups"}>
          Stops appear here after the daily register is saved.
        </EmptyState>
      ) : list.matchCount === 0 ? (
        <EmptyState icon={SearchX} title={`Nobody matches “${list.search}”`}>Try part of the name, the phone number or the address.</EmptyState>
      ) : (
        <ul className="deliveries-page__list" id={list.listId}>
          {list.pageRows.map((row, index) => (
            <DeliveryCard
              key={row.id}
              delivery={row}
              index={index}
              actionLabel={tab === "home" ? "Delivered" : "Collected"}
              canAct={tab === "home" ? loader.canComplete && !needsDeliverer : loader.canConfirmPickup}
              onAction={() => act(row.id)}
              onMoney={canTakeMoney ? () => setPaying(row) : undefined}
            />
          ))}
        </ul>
      )}
      <Pagination pagination={list.pagination} onPageChange={list.setPage} />
      {paying && (
        <RecordPaymentDialog
          customerId={paying.customer_id}
          customerName={paying.customer_name}
          onDone={(message) => {
            setPaying(null);
            if (message) toast.success(message);
          }}
        />
      )}
    </div>
  );
}
