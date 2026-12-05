import { useSuspenseQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { Link } from "react-router";
import { BarChart } from "../../../components/ui/BarChart";
import { StatStrip, type Stat } from "../../../components/ui/StatStrip";
import { monthLong } from "../../../lib/dates";
import { formatLitres, formatMoney } from "../../../lib/format";
import { collectionsChartQuery, dashboardQuery, milkChartQuery } from "../api/dashboard.api";
import { AlertList } from "./AlertList";
import { HerdCard } from "./HerdCard";
import { StaffCard } from "./StaffCard";
import "./TodayDashboard.css";

/** Today's numbers, what needs doing, the last 30 days and this month, for staff with dashboard access. */
export function TodayDashboard({ money, reports }: { money: boolean; reports: boolean }) {
  const { data } = useSuspenseQuery(dashboardQuery());
  const { data: milk } = useSuspenseQuery(milkChartQuery());
  const { today, month, cows, staff } = data;
  const working = today.attendance.present + today.attendance.half_day;
  const expected = working + today.attendance.leave + today.attendance.absent + today.attendance.not_marked;

  const monthStats: Stat[] = [
    { label: "Milk produced", value: formatLitres(month.milk_produced) },
    { label: "Milk given", value: formatLitres(month.milk_given) },
  ];
  if (month.sales !== null && month.collected !== null && month.expenses !== null && month.staff_paid !== null && month.profit !== null) {
    monthStats.push(
      { label: "Milk sales", value: formatMoney(month.sales), tone: "success" },
      { label: "Money received", value: formatMoney(month.collected) },
      { label: "Costs and staff pay", value: formatMoney(month.expenses + month.staff_paid) },
      { label: month.profit >= 0 ? "Profit" : "Loss", value: formatMoney(Math.abs(month.profit)), tone: month.profit >= 0 ? "success" : "danger" },
    );
  }

  return (
    <div className="today-dashboard">
      <section className="today-dashboard__section" aria-labelledby="dash-alerts">
        <h2 id="dash-alerts">Needs doing</h2>
        <AlertList alerts={today.alerts} />
      </section>

      <section className="today-dashboard__section" aria-labelledby="dash-today">
        <h2 id="dash-today">Today so far</h2>
        <StatStrip
          label="Today"
          stats={[
            { label: "Milk milked", value: formatLitres(today.milk_produced.total), tone: "success" },
            {
              label: "Milk given",
              value: formatLitres(today.milk_given.total),
              note: `to ${today.milk_given.customers} ${today.milk_given.customers === 1 ? "customer" : "customers"}`,
            },
            { label: "Deliveries done", value: `${today.deliveries.done} of ${today.deliveries.done + today.deliveries.pending}` },
            { label: "Staff at work", value: `${working} of ${expected}` },
          ]}
        />
      </section>

      <div className="today-dashboard__charts">
        <section className="today-dashboard__card" aria-label="Milk in the last 30 days">
          <BarChart title="Milk produced, last 30 days" points={milk.days.map((d) => ({ date: d.date, value: d.litres }))} format={formatLitres} />
        </section>
        {money && <CollectionsCard />}
      </div>

      <section className="today-dashboard__section" aria-labelledby="dash-month">
        <h2 id="dash-month">{monthLong(month.start_date)} so far</h2>
        <StatStrip label="This month" stats={monthStats} />
        {data.outstanding && (
          <Link to={reports ? "/reports?report=outstanding" : "/bills"} className="today-dashboard__owed">
            <span>
              <strong className="num">{formatMoney(data.outstanding.total)}</strong> to collect from {data.outstanding.customers} customers
              {data.outstanding.overdue > 0 && <>, <strong className="num">{formatMoney(data.outstanding.overdue)}</strong> overdue</>}
            </span>
            <ChevronRight aria-hidden="true" size={18} />
          </Link>
        )}
      </section>

      <div className="today-dashboard__charts">
        <HerdCard cows={cows} />
        <StaffCard staff={staff} />
      </div>
    </div>
  );
}

function CollectionsCard() {
  const { data } = useSuspenseQuery(collectionsChartQuery());
  return (
    <section className="today-dashboard__card" aria-label="Money received in the last 30 days">
      <BarChart title="Money received, last 30 days" points={data.days.map((d) => ({ date: d.date, value: d.total }))} format={formatMoney} emptyLabel="No money received in these days" />
    </section>
  );
}
