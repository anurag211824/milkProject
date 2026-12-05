import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, RefreshCcw } from "lucide-react";
import { useState } from "react";
import { useLoaderData, useSearchParams } from "react-router";
import { Button, ButtonLink } from "../../../components/ui/Button";
import { LinkTabs, type TabItem } from "../../../components/ui/LinkTabs";
import { Pagination } from "../../../components/ui/Pagination";
import { ProfileHeader } from "../../../components/ui/ProfileHeader";
import { useToast } from "../../../components/ui/toastContext";
import { formatDate, formatMoney, todayIso } from "../../../lib/format";
import { FeedTable } from "../../cow-feed/components/FeedTable";
import { HealthTable } from "../../cow-health/components/HealthTable";
import { MilkTable } from "../../milk/components/MilkTable";
import { cowFeedQuery, cowHealthQuery, cowMilkQuery, cowQuery, productionQuery, type CowTab } from "../api/cows.api";
import { ageFrom } from "../age";
import { CowStatusChip, HealthChip } from "../components/cowLabels";
import { CowProduction } from "../components/CowProduction";
import { CowStatusDialog } from "../components/CowStatusDialog";
import type { cowLoader } from "../routes";
import "./CowProfilePage.css";

export function CowProfilePage() {
  const { id, tab, page, canWrite, canMilk, canHealth, canFeed } = useLoaderData<typeof cowLoader>();
  const { data: cow } = useSuspenseQuery(cowQuery(id));
  const { data: production } = useSuspenseQuery(productionQuery(id));
  const [changing, setChanging] = useState(false);
  const toast = useToast();

  const tabs: TabItem<CowTab>[] = [{ value: "overview", label: "Overview" }];
  if (canMilk) tabs.push({ value: "milk", label: "Milk" });
  if (canHealth) tabs.push({ value: "health", label: "Health" });
  if (canFeed) tabs.push({ value: "feed", label: "Feed" });

  return (
    <div className="cow-profile-page">
      <ButtonLink to="/cows" variant="ghost" icon={ArrowLeft} className="cow-profile-page__back">Cows</ButtonLink>
      <ProfileHeader
        name={cow.name}
        chips={<><CowStatusChip status={cow.status} /><HealthChip status={cow.health_status} /></>}
        facts={[
          { label: "Breed", value: cow.breed },
          { label: "Age", value: `${ageFrom(cow.date_of_birth, todayIso())} (born ${formatDate(cow.date_of_birth)})` },
          { label: "Bought", value: `${formatDate(cow.purchase_date)} for ${formatMoney(cow.purchase_price)}` },
          ...(cow.next_checkup ? [{ label: "Next checkup", value: formatDate(cow.next_checkup) }] : []),
        ]}
        actions={canWrite && cow.status !== "sold" && cow.status !== "dead" && (
          <Button variant="secondary" icon={RefreshCcw} onClick={() => setChanging(true)}>Change status</Button>
        )}
      />
      <LinkTabs tabs={tabs} current={tab} label="Cow sections" />
      {tab === "overview" && (
        <section className="cow-profile-page__panel" aria-labelledby="cow-milk-year">
          <h2 id="cow-milk-year">Milk, last 12 months</h2>
          <CowProduction summary={production} />
        </section>
      )}
      {tab === "milk" && canMilk && <MilkTab id={id} page={page} />}
      {tab === "health" && canHealth && <HealthTab id={id} page={page} />}
      {tab === "feed" && canFeed && <FeedTab id={id} page={page} />}
      {changing && <CowStatusDialog cow={cow} onDone={(message) => { setChanging(false); if (message) toast.success(message); }} />}
    </div>
  );
}

/** Moves a tab to another page, keeping the tab in the URL. */
function usePageChange() {
  const [searchParams, setSearchParams] = useSearchParams();
  return (next: number) => {
    const params = new URLSearchParams(searchParams);
    params.set("page", String(next));
    setSearchParams(params);
  };
}

function MilkTab({ id, page }: { id: number; page: number }) {
  const { data } = useSuspenseQuery(cowMilkQuery(id, page));
  const onPageChange = usePageChange();
  return (
    <>
      <MilkTable rows={data.rows} />
      <Pagination pagination={data.pagination} onPageChange={onPageChange} />
    </>
  );
}

function HealthTab({ id, page }: { id: number; page: number }) {
  const { data } = useSuspenseQuery(cowHealthQuery(id, page));
  const onPageChange = usePageChange();
  return (
    <>
      <HealthTable rows={data.rows} showCow={false} />
      <Pagination pagination={data.pagination} onPageChange={onPageChange} />
    </>
  );
}

function FeedTab({ id, page }: { id: number; page: number }) {
  const { data } = useSuspenseQuery(cowFeedQuery(id, page));
  const onPageChange = usePageChange();
  return (
    <>
      <FeedTable rows={data.rows} showCow={false} />
      <Pagination pagination={data.pagination} onPageChange={onPageChange} />
    </>
  );
}
