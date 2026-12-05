import { useSuspenseQuery } from "@tanstack/react-query";
import { Beef, ChevronRight, Plus } from "lucide-react";
import { useState } from "react";
import { Link, useLoaderData, useSearchParams } from "react-router";
import { Button } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { PageHeader } from "../../../components/ui/PageHeader";
import { Pagination } from "../../../components/ui/Pagination";
import { SearchBox } from "../../../components/ui/SearchBox";
import { SegmentedControl } from "../../../components/ui/SegmentedControl";
import { StatStrip } from "../../../components/ui/StatStrip";
import { useToast } from "../../../components/ui/toastContext";
import { formatLitres, todayIso } from "../../../lib/format";
import { cowsQuery, cowSummaryQuery, type CowGroup } from "../api/cows.api";
import { ageFrom } from "../age";
import { AddCowDialog } from "../components/AddCowDialog";
import { CowStatusChip, HealthChip } from "../components/cowLabels";
import { cowListParams, type cowsLoader } from "../routes";
import "./CowsPage.css";

export function CowsPage() {
  const { canWrite } = useLoaderData<typeof cowsLoader>();
  const [searchParams, setSearchParams] = useSearchParams();
  const params = cowListParams(searchParams);
  const { data } = useSuspenseQuery(cowsQuery(params.group, params.search, params.page));
  const { data: summary } = useSuspenseQuery(cowSummaryQuery());
  const [adding, setAdding] = useState(false);
  const toast = useToast();
  const today = todayIso();

  function set(name: string, value: string) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(name, value);
    else next.delete(name);
    if (name !== "page") next.delete("page");
    setSearchParams(next, { replace: name !== "page", preventScrollReset: name !== "page" });
  }

  return (
    <div className="cows-page">
      <PageHeader
        title="Cows"
        description="Every cow, her milk and her health. Open a cow to see her whole year."
        actions={canWrite && <Button icon={Plus} onClick={() => setAdding(true)}>Add cow</Button>}
      />
      <StatStrip
        label="Herd"
        stats={[
          { label: "On the farm", value: String(summary.in_herd) },
          { label: "Giving milk", value: String(summary.active), tone: "success" },
          { label: "Dry", value: String(summary.dry), tone: "info" },
          { label: "Sick now", value: String(summary.sick_now), tone: summary.sick_now > 0 ? "danger" : "default" },
        ]}
      />
      <div className="cows-page__filters">
        <SegmentedControl<CowGroup>
          label="Show"
          value={params.group}
          options={[{ value: "herd", label: "On the farm" }, { value: "sold", label: "Sold" }, { value: "dead", label: "Dead" }, { value: "all", label: "All" }]}
          onChange={(value) => set("group", value === "herd" ? "" : value)}
        />
        <SearchBox label="Find a cow" placeholder="Name or breed" value={params.search} onSearch={(value) => set("search", value)} />
      </div>
      {data.rows.length === 0 ? (
        <EmptyState icon={Beef} title="No cows here" action={canWrite && <Button icon={Plus} onClick={() => setAdding(true)}>Add cow</Button>} />
      ) : (
        <ul className="cows-page__grid">
          {data.rows.map((cow, index) => (
            <li key={cow.id} style={{ "--row-index": Math.min(index, 12) }}>
              <Link to={`/cows/${cow.id}`} className="cows-page__card" viewTransition>
                <span className="cows-page__name">
                  <strong>{cow.name}</strong>
                  <span>{cow.breed} · {ageFrom(cow.date_of_birth, today)}</span>
                </span>
                <span className="cows-page__litres num">{cow.status === "active" ? formatLitres(cow.avg_daily_litres) : ""}<small>{cow.status === "active" ? "a day" : ""}</small></span>
                <span className="cows-page__chips">
                  <CowStatusChip status={cow.status} />
                  <HealthChip status={cow.health_status} />
                </span>
                <ChevronRight aria-hidden="true" size={20} className="cows-page__arrow" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Pagination pagination={data.pagination} onPageChange={(page) => set("page", String(page))} />
      {adding && <AddCowDialog onDone={(message) => { setAdding(false); if (message) toast.success(message); }} />}
    </div>
  );
}
