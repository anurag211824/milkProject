import { REPORTS, type ReportGroup, type ReportKey } from "@milk/shared";
import { UserRound } from "lucide-react";
import { Suspense, useState } from "react";
import { Link, useLoaderData, useSearchParams } from "react-router";
import { Button } from "../../../components/ui/Button";
import { PageHeader } from "../../../components/ui/PageHeader";
import { Skeleton } from "../../../components/ui/Skeleton";
import { CustomerPicker } from "../../customers/components/CustomerPicker";
import { ReportPeriod } from "../components/ReportPeriod";
import { ReportView } from "../components/ReportView";
import { needsPick, reportParams, type reportsLoader } from "../routes";
import "./ReportsPage.css";

const GROUPS: readonly { group: ReportGroup; label: string }[] = [
  { group: "money", label: "Money" },
  { group: "farm", label: "Farm" },
  { group: "team", label: "Staff" },
];

export function ReportsPage() {
  const { allowed } = useLoaderData<typeof reportsLoader>();
  const [searchParams, setSearchParams] = useSearchParams();
  const params = reportParams(searchParams, allowed);
  const info = REPORTS[params.report];
  const [picking, setPicking] = useState(false);

  function update(changes: Record<string, string | undefined>) {
    const next = new URLSearchParams(searchParams);
    for (const [name, value] of Object.entries(changes)) {
      if (value) next.set(name, value);
      else next.delete(name);
    }
    setSearchParams(next, { replace: true, preventScrollReset: true });
  }

  /** Switching report keeps the chosen dates (and customer), so comparing reports is one tap. */
  function linkTo(key: ReportKey) {
    const next = new URLSearchParams(searchParams);
    next.set("report", key);
    return { search: next.toString() };
  }

  const showPicker = info.needsCustomer === true && (picking || needsPick(params));
  return (
    <div className="reports-page">
      <PageHeader title="Reports" description="Pick a report and the dates. Download it for Excel or as a PDF to print or share." />
      <div className="reports-page__layout">
        <nav className="reports-page__menu" aria-label="Reports">
          {GROUPS.map(({ group, label }) => {
            const keys = allowed.filter((key) => REPORTS[key].group === group);
            if (keys.length === 0) return null;
            return (
              <div key={group} className="reports-page__group">
                <p className="reports-page__group-title">{label}</p>
                <ul>
                  {keys.map((key) => (
                    <li key={key}>
                      <Link to={linkTo(key)} replace preventScrollReset aria-current={key === params.report ? "page" : undefined}>
                        {REPORTS[key].title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </nav>
        <section className="reports-page__main" aria-labelledby="report-title">
          <div className="reports-page__title">
            <h2 id="report-title">{info.title}</h2>
            <p>{info.description}</p>
          </div>
          <ReportPeriod params={params} onChange={update} />
          {info.needsCustomer && !showPicker && (
            <Button variant="ghost" icon={UserRound} onClick={() => setPicking(true)} className="reports-page__change">Choose another customer</Button>
          )}
          {showPicker ? (
            <CustomerPicker
              label="Whose account?"
              onPick={(customer) => {
                setPicking(false);
                update({ customer_id: String(customer.id) });
              }}
            />
          ) : (
            <Suspense fallback={<Skeleton rows={8} label="Loading report" />}>
              <ReportView params={params} />
            </Suspense>
          )}
        </section>
      </div>
    </div>
  );
}
