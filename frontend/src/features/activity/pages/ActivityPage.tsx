import { useSuspenseQuery } from "@tanstack/react-query";
import { History, X } from "lucide-react";
import { useSearchParams } from "react-router";
import { Button } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { PageHeader } from "../../../components/ui/PageHeader";
import { Pagination } from "../../../components/ui/Pagination";
import { Select } from "../../../components/ui/Select";
import { TextInput } from "../../../components/ui/TextInput";
import { todayIso } from "../../../lib/format";
import { activityFiltersQuery, activityParams, activityQuery } from "../api/activity.api";
import { entityLabel } from "../activityWords";
import { ActivityItem } from "../components/ActivityItem";
import "./ActivityPage.css";

export function ActivityPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const params = activityParams(searchParams);
  const { data } = useSuspenseQuery(activityQuery(params));
  const { data: filters } = useSuspenseQuery(activityFiltersQuery());

  function set(changes: Record<string, string>) {
    const next = new URLSearchParams(searchParams);
    for (const [name, value] of Object.entries(changes)) {
      if (value) next.set(name, value);
      else next.delete(name);
    }
    if (!("page" in changes)) next.delete("page");
    setSearchParams(next, { replace: true, preventScrollReset: true });
  }

  const filtered = Boolean(params.entity || params.actor || params.startDate || params.endDate);
  return (
    <div className="activity-page">
      <PageHeader title="Activity log" description="Every change, correction and deletion: who did it, when, and what it was before." />
      <div className="activity-page__filters">
        <label>
          <span>What</span>
          <Select
            value={params.entity}
            placeholder="Everything"
            options={filters.entities.map((e) => ({ value: e.entity, label: `${entityLabel(e.entity)} (${e.count})` }))}
            onChange={(event) => set({ entity: event.target.value })}
          />
        </label>
        <label>
          <span>Who</span>
          <Select
            value={params.actor === null ? "" : String(params.actor)}
            placeholder="Anyone"
            options={filters.actors.map((a) => ({ value: String(a.id), label: a.name }))}
            onChange={(event) => set({ actor: event.target.value })}
          />
        </label>
        <label>
          <span>From</span>
          <TextInput type="date" value={params.startDate} max={params.endDate || todayIso()} onChange={(event) => set({ startDate: event.target.value })} />
        </label>
        <label>
          <span>To</span>
          <TextInput type="date" value={params.endDate} min={params.startDate || undefined} max={todayIso()} onChange={(event) => set({ endDate: event.target.value })} />
        </label>
        {filtered && <Button variant="ghost" icon={X} onClick={() => setSearchParams(new URLSearchParams(), { replace: true })}>Clear</Button>}
      </div>
      {data.rows.length === 0 ? (
        <EmptyState icon={History} title="Nothing found" />
      ) : (
        <ul className="activity-page__list">
          {data.rows.map((log) => <ActivityItem key={log.id} log={log} />)}
        </ul>
      )}
      <Pagination pagination={data.pagination} onPageChange={(page) => set({ page: String(page) })} />
    </div>
  );
}
