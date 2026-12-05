import { ROLE_LABELS } from "@milk/shared";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, CircleCheck, CircleMinus, LogOut, Pencil, Phone, UserCheck } from "lucide-react";
import { useState } from "react";
import { useLoaderData, useSearchParams } from "react-router";
import { Button, ButtonLink } from "../../../components/ui/Button";
import { Chip } from "../../../components/ui/Chip";
import { LinkTabs, type TabItem } from "../../../components/ui/LinkTabs";
import { Pagination } from "../../../components/ui/Pagination";
import { ProfileHeader, type ProfileFact } from "../../../components/ui/ProfileHeader";
import { useToast } from "../../../components/ui/toastContext";
import { formatDate, formatMoney } from "../../../lib/format";
import { withPage } from "../../../lib/pageParam";
import { StaffPaymentsTable } from "../../payroll/components/StaffPaymentsTable";
import { attendanceQuery, employeeDeliveriesQuery, employeePaymentsQuery, employeeQuery, type StaffTab } from "../api/staff.queries";
import { AttendanceActivity } from "../components/AttendanceActivity";
import { DeliveryHistoryTable } from "../components/DeliveryHistoryTable";
import { EditStaffDialog } from "../components/EditStaffDialog";
import { StaffStatusDialog } from "../components/StaffStatusDialog";
import type { staffProfileLoader } from "../routes";
import "./StaffProfilePage.css";

export function StaffProfilePage() {
  const { id, tab, page, own, canSeeAttendance, canSeePay, canSeeDeliveries, canWrite, canList, isOwner } = useLoaderData<typeof staffProfileLoader>();
  const { data: person } = useSuspenseQuery(employeeQuery(id));
  const [dialog, setDialog] = useState<"edit" | "status" | null>(null);
  const toast = useToast();

  const facts: ProfileFact[] = [
    { label: "Phone", value: <a href={`tel:${person.phone}`} className="num">{person.phone}</a> },
  ];
  if (person.email) facts.push({ label: "Email", value: person.email });
  if (person.joining_date) facts.push({ label: "Joined", value: formatDate(person.joining_date) });
  if (person.leaving_date) facts.push({ label: "Left", value: formatDate(person.leaving_date) });
  if (person.monthly_salary !== undefined) facts.push({ label: "Monthly salary", value: <span className="num">{formatMoney(person.monthly_salary)}</span> });

  const tabs: TabItem<StaffTab>[] = [];
  if (canSeeAttendance) tabs.push({ value: "attendance", label: "Attendance" });
  if (canSeePay) tabs.push({ value: "pay", label: "Pay" });
  if (canSeeDeliveries && (person.role === "delivery_boy" || tab === "deliveries")) tabs.push({ value: "deliveries", label: "Deliveries" });
  const fullDetails = person.joining_date !== undefined;

  return (
    <div className="staff-profile-page">
      {canList && <ButtonLink to="/staff" variant="ghost" icon={ArrowLeft} className="staff-profile-page__back">Staff</ButtonLink>}
      <ProfileHeader
        name={person.name}
        chips={
          <>
            <Chip tone="info">{ROLE_LABELS[person.role]}</Chip>
            {person.is_active ? <Chip tone="success" icon={CircleCheck}>Working</Chip> : <Chip icon={CircleMinus}>Left</Chip>}
            {person.has_login !== undefined && (person.has_login ? <Chip>Can sign in</Chip> : <Chip>No login</Chip>)}
          </>
        }
        facts={facts}
        actions={
          <>
            <ButtonLink to={`tel:${person.phone}`} icon={Phone} reloadDocument>Call</ButtonLink>
            {canWrite && fullDetails && <Button variant="secondary" icon={Pencil} onClick={() => setDialog("edit")}>Edit</Button>}
            {canWrite && fullDetails && !own && (
              <Button variant="ghost" icon={person.is_active ? LogOut : UserCheck} onClick={() => setDialog("status")}>
                {person.is_active ? "Mark as left" : "Mark as working"}
              </Button>
            )}
          </>
        }
      />
      {tabs.length > 1 && <LinkTabs tabs={tabs} current={tab} label="Staff sections" />}
      {tab === "attendance" && (
        <section className="staff-profile-page__section" aria-labelledby="staff-attendance">
          <h2 id="staff-attendance">Attendance, last 12 months</h2>
          {canSeeAttendance ? <AttendanceSection id={id} /> : <p className="staff-profile-page__muted">Your role cannot see attendance.</p>}
        </section>
      )}
      {tab === "pay" && canSeePay && <PaySection id={id} page={page} />}
      {tab === "deliveries" && canSeeDeliveries && <DeliveriesSection id={id} page={page} />}
      {dialog === "edit" && (
        <EditStaffDialog person={person} isOwner={isOwner} own={own} onDone={(message) => { setDialog(null); if (message) toast.success(message); }} />
      )}
      {dialog === "status" && <StaffStatusDialog person={person} onDone={(message) => { setDialog(null); if (message) toast.success(message); }} />}
    </div>
  );
}

function AttendanceSection({ id }: { id: number }) {
  const { data } = useSuspenseQuery(attendanceQuery(id));
  if (data.totals.marked_days === 0) {
    return <p className="staff-profile-page__muted">No attendance has been marked for this person yet.</p>;
  }
  return <AttendanceActivity history={data} />;
}

function usePageChange() {
  const [searchParams, setSearchParams] = useSearchParams();
  return (page: number) => setSearchParams(withPage(searchParams, page));
}

function PaySection({ id, page }: { id: number; page: number }) {
  const { data } = useSuspenseQuery(employeePaymentsQuery(id, page));
  const onPageChange = usePageChange();
  return (
    <section className="staff-profile-page__section" aria-labelledby="staff-pay">
      <h2 id="staff-pay">Salary, advances and bonuses</h2>
      <StaffPaymentsTable rows={data.rows} showPerson={false} />
      <Pagination pagination={data.pagination} onPageChange={onPageChange} />
    </section>
  );
}

function DeliveriesSection({ id, page }: { id: number; page: number }) {
  const { data } = useSuspenseQuery(employeeDeliveriesQuery(id, page));
  const onPageChange = usePageChange();
  return (
    <section className="staff-profile-page__section" aria-labelledby="staff-deliveries">
      <h2 id="staff-deliveries">Deliveries done</h2>
      <DeliveryHistoryTable rows={data.rows} />
      <Pagination pagination={data.pagination} onPageChange={onPageChange} />
    </section>
  );
}
