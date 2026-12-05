import { useSuspenseQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLoaderData, useSearchParams } from "react-router";
import { ButtonLink } from "../../../components/ui/Button";
import { LinkTabs } from "../../../components/ui/LinkTabs";
import { PageHeader } from "../../../components/ui/PageHeader";
import { StatStrip } from "../../../components/ui/StatStrip";
import { TextInput } from "../../../components/ui/TextInput";
import { addDaysIso, monthLong } from "../../../lib/dates";
import { formatLongDate, todayIso } from "../../../lib/format";
import { attendanceDayQuery, attendanceMonthQuery } from "../api/attendance.api";
import { AttendanceMonthTable } from "../components/AttendanceMonthTable";
import { AttendanceSheet } from "../components/AttendanceSheet";
import { attendanceParams, type AttendanceView, type attendanceLoader } from "../routes";
import "./AttendancePage.css";

export function AttendancePage() {
  const { canWrite } = useLoaderData<typeof attendanceLoader>();
  const [searchParams, setSearchParams] = useSearchParams();
  const params = attendanceParams(searchParams);
  const today = todayIso();

  function set(name: string, value: string) {
    const next = new URLSearchParams(searchParams);
    next.set(name, value);
    setSearchParams(next, { replace: true, preventScrollReset: true });
  }

  const linkWith = (name: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    next.set(name, value);
    return { search: next.toString() };
  };

  return (
    <div className="attendance-page">
      <PageHeader title="Attendance" description="Tap P, ½, L or A for each person. It saves straight away." />
      <LinkTabs<AttendanceView>
        tabs={[{ value: "day", label: "Day sheet" }, { value: "month", label: "Month" }]}
        current={params.view}
        param="view"
        label="Attendance views"
      />
      {params.view === "day" ? (
        <>
          <div className="attendance-page__picker">
            <ButtonLink to={linkWith("date", addDaysIso(params.date, -1))} replace variant="secondary" icon={ChevronLeft} aria-label="Day before">
              Before
            </ButtonLink>
            <label className="attendance-page__date">
              <span className="visually-hidden">Date</span>
              <TextInput type="date" value={params.date} max={today} onChange={(event) => event.target.value && set("date", event.target.value)} />
            </label>
            {params.date < today && (
              <ButtonLink to={linkWith("date", addDaysIso(params.date, 1))} replace variant="secondary" iconEnd={ChevronRight} aria-label="Next day">
                Next
              </ButtonLink>
            )}
            {params.date !== today && <ButtonLink to={linkWith("date", today)} replace variant="ghost">Today</ButtonLink>}
          </div>
          <DayView date={params.date} canWrite={canWrite} />
        </>
      ) : (
        <>
          <div className="attendance-page__picker">
            <label className="attendance-page__date">
              <span className="visually-hidden">Month</span>
              <TextInput type="month" value={params.month} max={today.slice(0, 7)} onChange={(event) => event.target.value && set("month", event.target.value)} />
            </label>
          </div>
          <MonthView month={params.month} />
        </>
      )}
    </div>
  );
}

function DayView({ date, canWrite }: { date: string; canWrite: boolean }) {
  const { data } = useSuspenseQuery(attendanceDayQuery(date));
  return (
    <section className="attendance-page__section" aria-labelledby="attendance-day">
      <h2 id="attendance-day">{formatLongDate(date)}</h2>
      <StatStrip
        label="Counts for the day"
        stats={[
          { label: "Present", value: String(data.counts.present), tone: "success" },
          { label: "Half day", value: String(data.counts.half_day), tone: "accent" },
          { label: "Leave", value: String(data.counts.leave), tone: "info" },
          { label: "Absent", value: String(data.counts.absent), tone: data.counts.absent > 0 ? "danger" : "default" },
          { label: "Not marked", value: String(data.counts.not_marked) },
        ]}
      />
      <AttendanceSheet sheet={data} canWrite={canWrite} />
    </section>
  );
}

function MonthView({ month }: { month: string }) {
  const { data } = useSuspenseQuery(attendanceMonthQuery(month));
  return (
    <section className="attendance-page__section" aria-labelledby="attendance-month">
      <h2 id="attendance-month">{monthLong(month)}</h2>
      <p className="attendance-page__note">Attendance counts present and leave as full days and a half day as half, out of the days marked.</p>
      <AttendanceMonthTable month={data} />
    </section>
  );
}
