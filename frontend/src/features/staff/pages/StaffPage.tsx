import { ROLE_LABELS } from "@milk/shared";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ChevronRight, Plus, UsersRound } from "lucide-react";
import { useState } from "react";
import { Link, useLoaderData, useSearchParams } from "react-router";
import { Button } from "../../../components/ui/Button";
import { Chip } from "../../../components/ui/Chip";
import { EmptyState } from "../../../components/ui/EmptyState";
import { PageHeader } from "../../../components/ui/PageHeader";
import { Pagination } from "../../../components/ui/Pagination";
import { SearchBox } from "../../../components/ui/SearchBox";
import { SegmentedControl } from "../../../components/ui/SegmentedControl";
import { useToast } from "../../../components/ui/toastContext";
import { withPage } from "../../../lib/pageParam";
import type { StaffGroup } from "../api/staff.api";
import { employeesQuery, staffListParams } from "../api/staff.queries";
import { AddStaffDialog } from "../components/AddStaffDialog";
import type { staffLoader } from "../routes";
import "./StaffPage.css";

/** Attendance this month as a word people understand at a glance. */
function rateTone(rate: number | null): "success" | "warning" | "danger" | "neutral" {
  if (rate === null) return "neutral";
  if (rate >= 90) return "success";
  return rate >= 75 ? "warning" : "danger";
}

export function StaffPage() {
  const { canWrite, isOwner } = useLoaderData<typeof staffLoader>();
  const [searchParams, setSearchParams] = useSearchParams();
  const params = staffListParams(searchParams);
  const { data } = useSuspenseQuery(employeesQuery(params.group, params.search, params.page));
  const [adding, setAdding] = useState(false);
  const toast = useToast();

  function set(name: string, value: string) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(name, value);
    else next.delete(name);
    next.delete("page");
    setSearchParams(next, { replace: true, preventScrollReset: true });
  }

  const addButton = canWrite && <Button icon={Plus} onClick={() => setAdding(true)}>Add staff</Button>;
  return (
    <div className="staff-page">
      <PageHeader title="Staff" description="Everyone who works here. Open a person to see their attendance, pay and work." actions={addButton} />
      <div className="staff-page__filters">
        <SegmentedControl<StaffGroup>
          label="Show"
          value={params.group}
          options={[{ value: "working", label: "Working" }, { value: "left", label: "Left" }, { value: "all", label: "All" }]}
          onChange={(value) => set("group", value === "working" ? "" : value)}
        />
        <SearchBox label="Find a person" placeholder="Name or mobile" value={params.search} onSearch={(value) => set("search", value)} />
      </div>
      {data.rows.length === 0 ? (
        <EmptyState icon={UsersRound} title="Nobody here" action={addButton} />
      ) : (
        <ul className="staff-page__list">
          {data.rows.map((person, index) => (
            <li key={person.id} style={{ "--row-index": Math.min(index, 12) }}>
              <Link to={`/staff/${person.id}`} className="staff-page__card" viewTransition>
                <span className="staff-page__avatar" aria-hidden="true">{person.name.slice(0, 1).toUpperCase()}</span>
                <span className="staff-page__who">
                  <strong>{person.name}</strong>
                  <span>{ROLE_LABELS[person.role]} · <span className="num">{person.phone}</span></span>
                </span>
                <span className="staff-page__rate">
                  {person.role === "owner" ? null : (
                    <Chip tone={rateTone(person.attendance_rate_month)}>
                      {person.attendance_rate_month === null ? "Not marked" : `${person.attendance_rate_month}% this month`}
                    </Chip>
                  )}
                  {!person.is_active && <Chip>Left</Chip>}
                </span>
                <ChevronRight aria-hidden="true" size={20} className="staff-page__arrow" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Pagination pagination={data.pagination} onPageChange={(page) => setSearchParams(withPage(searchParams, page))} />
      {adding && <AddStaffDialog isOwner={isOwner} onDone={(message) => { setAdding(false); if (message) toast.success(message); }} />}
    </div>
  );
}
