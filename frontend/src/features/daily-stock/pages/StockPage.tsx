import { useSuspenseQuery } from "@tanstack/react-query";
import { useLoaderData, useSearchParams } from "react-router";
import { PageHeader } from "../../../components/ui/PageHeader";
import { TextInput } from "../../../components/ui/TextInput";
import { formatLongDate, todayIso } from "../../../lib/format";
import { reconciliationQuery, stockDayQuery } from "../api/stock.api";
import { ReconciliationTable } from "../components/ReconciliationTable";
import { SessionStockCard } from "../components/SessionStockCard";
import type { stockLoader } from "../routes";
import "./StockPage.css";

/** Where the milk went: milked, given to customers, wasted, and what is left (for example sent to the collection centre). */
export function StockPage() {
  const { date, canWrite } = useLoaderData<typeof stockLoader>();
  const { data: day } = useSuspenseQuery(stockDayQuery(date));
  const { data: check } = useSuspenseQuery(reconciliationQuery());
  const [searchParams, setSearchParams] = useSearchParams();

  return (
    <div className="stock-page">
      <PageHeader title="Milk stock" description="Milked and given to customers fill in by themselves as milking and the register are saved. Only wasted milk is typed here." />
      <label className="stock-page__date">
        <span>{date === todayIso() ? "Today" : formatLongDate(date)}</span>
        <TextInput
          type="date"
          value={date}
          max={todayIso()}
          aria-label="Day"
          onChange={(event) => {
            const next = new URLSearchParams(searchParams);
            next.set("date", event.target.value);
            setSearchParams(next, { replace: true });
          }}
        />
      </label>
      <div className="stock-page__sessions" key={date}>
        <SessionStockCard date={date} session="morning" part={day.morning} canWrite={canWrite} />
        <SessionStockCard date={date} session="evening" part={day.evening} canWrite={canWrite} />
      </div>
      <section className="stock-page__check" aria-labelledby="stock-check">
        <h2 id="stock-check">Last 7 days check {check.problem_count > 0 && <span className="stock-page__problems">{check.problem_count} to look at</span>}</h2>
        <ReconciliationTable data={check} />
        <p className="stock-page__basis">{check.basis}</p>
      </section>
    </div>
  );
}
