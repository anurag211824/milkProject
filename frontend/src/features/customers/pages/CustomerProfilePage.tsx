import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, CircleCheck, CircleMinus, FilePlus2, IndianRupee, MessageCircle, Pencil, Power, Store, Truck } from "lucide-react";
import { useState } from "react";
import { useLoaderData, useSearchParams } from "react-router";
import { Alert } from "../../../components/ui/Alert";
import { Button, ButtonLink } from "../../../components/ui/Button";
import { Chip } from "../../../components/ui/Chip";
import { LinkTabs, type TabItem } from "../../../components/ui/LinkTabs";
import { ProfileHeader } from "../../../components/ui/ProfileHeader";
import { useToast } from "../../../components/ui/toastContext";
import { formatDate } from "../../../lib/format";
import { RecordPaymentDialog } from "../../payments/components/RecordPaymentDialog";
import { customerCalendarQuery, customerQuery, type CustomerTab } from "../api/customers.queries";
import { BillsTab } from "../components/BillsTab";
import { ChangePlanDialog } from "../components/ChangePlanDialog";
import { CurrentPlan } from "../components/CurrentPlan";
import { CustomerActivity } from "../components/CustomerActivity";
import { EditCustomerDialog } from "../components/EditCustomerDialog";
import { EndPlanDialog } from "../components/EndPlanDialog";
import { EntriesTab } from "../components/EntriesTab";
import { LedgerTab } from "../components/LedgerTab";
import { PaymentsTab } from "../components/PaymentsTab";
import { PlansTab } from "../components/PlansTab";
import { StatusDialog } from "../components/StatusDialog";
import type { customerLoader } from "../routes";
import "./CustomerProfilePage.css";

type Open = "edit" | "plan" | "end" | "status" | "pay" | null;

export function CustomerProfilePage() {
  const { id, tab, page, canWrite, canEntries, canBills, canPayments, canMakeBill, canTakePayment } = useLoaderData<typeof customerLoader>();
  const { data: customer } = useSuspenseQuery(customerQuery(id));
  const { data: calendar } = useSuspenseQuery(customerCalendarQuery(id));
  const [searchParams] = useSearchParams();
  const [open, setOpen] = useState<Open>(null);
  const toast = useToast();
  const plan = customer.active_plan;

  const tabs: TabItem<CustomerTab>[] = [{ value: "overview", label: "Overview" }, { value: "plans", label: "Plans" }];
  if (canEntries) tabs.push({ value: "entries", label: "Milk entries" });
  if (canBills) tabs.push({ value: "bills", label: "Bills" });
  if (canPayments) tabs.push({ value: "payments", label: "Payments" });
  if (canBills) tabs.push({ value: "ledger", label: "Ledger" });

  function done(message: string) {
    setOpen(null);
    if (message) toast.success(message);
  }

  return (
    <div className="customer-profile-page">
      <ButtonLink to="/customers" variant="ghost" icon={ArrowLeft} className="customer-profile-page__back">Customers</ButtonLink>
      {searchParams.get("added") && <Alert tone="success" title={`${customer.name} was added.`}>They now appear in the daily register.</Alert>}
      <ProfileHeader
        name={customer.name}
        chips={
          <>
            {customer.is_active ? <Chip tone="success" icon={CircleCheck}>Active</Chip> : <Chip icon={CircleMinus}>Inactive</Chip>}
            {plan && (plan.is_home_delivery ? <Chip tone="info" icon={Truck}>Home delivery</Chip> : <Chip icon={Store}>Pickup</Chip>)}
          </>
        }
        facts={[
          { label: "WhatsApp", value: <a href={`https://wa.me/91${customer.whatsapp_no}`} target="_blank" rel="noreferrer" className="num">{customer.whatsapp_no}</a> },
          { label: "Address", value: customer.address },
          { label: "Customer since", value: formatDate(customer.created_at.slice(0, 10)) },
        ]}
        actions={
          <>
            {canTakePayment && <Button icon={IndianRupee} onClick={() => setOpen("pay")}>Take payment</Button>}
            {canMakeBill && <ButtonLink to={`/bills/new?customer=${customer.id}`} icon={FilePlus2}>Make bill</ButtonLink>}
            <ButtonLink to={`https://wa.me/91${customer.whatsapp_no}`} reloadDocument target="_blank" icon={MessageCircle}>WhatsApp</ButtonLink>
            {canWrite && <Button variant="secondary" icon={Pencil} onClick={() => setOpen("edit")}>Edit</Button>}
            {canWrite && <Button variant="ghost" icon={Power} onClick={() => setOpen("status")}>{customer.is_active ? "Mark inactive" : "Make active"}</Button>}
          </>
        }
      />
      <LinkTabs tabs={tabs} current={tab} label="Customer sections" />
      {tab === "overview" && (
        <div className="customer-profile-page__overview">
          <section className="customer-profile-page__panel" aria-labelledby="customer-plan">
            <h2 id="customer-plan">Milk plan today</h2>
            <CurrentPlan plan={plan} canWrite={canWrite} onChange={() => setOpen("plan")} onEnd={() => setOpen("end")} />
          </section>
          <section className="customer-profile-page__panel" aria-labelledby="customer-activity">
            <h2 id="customer-activity">Milk taken, last 12 months</h2>
            <CustomerActivity calendar={calendar} />
          </section>
        </div>
      )}
      {tab === "plans" && <PlansTab id={id} />}
      {tab === "entries" && canEntries && <EntriesTab id={id} page={page} />}
      {tab === "bills" && canBills && <BillsTab id={id} page={page} />}
      {tab === "payments" && canPayments && <PaymentsTab id={id} page={page} />}
      {tab === "ledger" && canBills && <LedgerTab id={id} />}

      {open === "edit" && <EditCustomerDialog customer={customer} onDone={done} />}
      {open === "plan" && <ChangePlanDialog current={plan} onDone={done} />}
      {open === "end" && plan && <EndPlanDialog plan={plan} onDone={done} />}
      {open === "status" && <StatusDialog customer={customer} onDone={done} />}
      {open === "pay" && <RecordPaymentDialog customerId={customer.id} customerName={customer.name} onDone={done} />}
    </div>
  );
}
