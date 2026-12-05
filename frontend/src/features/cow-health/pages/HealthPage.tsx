import { useSuspenseQuery } from "@tanstack/react-query";
import { Stethoscope } from "lucide-react";
import { useState } from "react";
import { useLoaderData, useSearchParams } from "react-router";
import { Button } from "../../../components/ui/Button";
import { LinkTabs } from "../../../components/ui/LinkTabs";
import { PageHeader } from "../../../components/ui/PageHeader";
import { Pagination } from "../../../components/ui/Pagination";
import { StatStrip } from "../../../components/ui/StatStrip";
import { useToast } from "../../../components/ui/toastContext";
import { checkupsDueQuery, healthListQuery, sickCowsQuery } from "../api/health.api";
import { HealthCheckDialog } from "../components/HealthCheckDialog";
import { HealthTable } from "../components/HealthTable";
import type { HealthTab, healthLoader } from "../routes";
import "./HealthPage.css";

/** For the vet and the owner: who is sick, whose checkup is due, and every check made. */
export function HealthPage() {
  const { tab, page, canWrite } = useLoaderData<typeof healthLoader>();
  const { data: sick } = useSuspenseQuery(sickCowsQuery());
  const { data: due } = useSuspenseQuery(checkupsDueQuery());
  const [recording, setRecording] = useState(false);
  const toast = useToast();
  const late = due.filter((record) => record.checkup_overdue).length;

  return (
    <div className="health-page">
      <PageHeader
        title="Cow health"
        description="Sick cows and checkups that are due come first."
        actions={canWrite && <Button icon={Stethoscope} onClick={() => setRecording(true)}>Record a check</Button>}
      />
      <StatStrip
        label="Health"
        stats={[
          { label: "Sick or treating", value: String(sick.length), tone: sick.length > 0 ? "danger" : "success" },
          { label: "Checkups due (2 weeks)", value: String(due.length), tone: due.length > 0 ? "accent" : "default" },
          { label: "Checkups late", value: String(late), tone: late > 0 ? "danger" : "default" },
        ]}
      />
      <LinkTabs<HealthTab>
        label="Health lists"
        current={tab}
        tabs={[{ value: "sick", label: `Sick now (${sick.length})` }, { value: "due", label: `Checkups due (${due.length})` }, { value: "all", label: "All checks" }]}
      />
      {tab === "sick" && <HealthTable rows={sick} empty="No sick cows. All good." />}
      {tab === "due" && <HealthTable rows={due} empty="No checkups due in the next two weeks" />}
      {tab === "all" && <AllChecks page={page} />}
      {recording && <HealthCheckDialog onDone={(message) => { setRecording(false); if (message) toast.success(message); }} />}
    </div>
  );
}

function AllChecks({ page }: { page: number }) {
  const { data } = useSuspenseQuery(healthListQuery(page));
  const [searchParams, setSearchParams] = useSearchParams();
  return (
    <>
      <HealthTable rows={data.rows} />
      <Pagination
        pagination={data.pagination}
        onPageChange={(next) => {
          const params = new URLSearchParams(searchParams);
          params.set("page", String(next));
          setSearchParams(params);
        }}
      />
    </>
  );
}
