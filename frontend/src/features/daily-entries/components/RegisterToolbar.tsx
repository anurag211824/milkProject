import type { Session } from "@milk/shared";
import { ChevronLeft, ChevronRight, Moon, Sun } from "lucide-react";
import { useSearchParams } from "react-router";
import { addDaysIso } from "../../../lib/dates";
import { formatLongDate, todayIso } from "../../../lib/format";
import "./RegisterToolbar.css";

/** Day (with previous / next / today) and Morning / Evening, all kept in the URL. */
export function RegisterToolbar({ date, session }: { date: string; session: Session }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const today = todayIso();

  function go(next: { date?: string; session?: Session }) {
    const params = new URLSearchParams(searchParams);
    if (next.date) params.set("date", next.date);
    if (next.session) params.set("session", next.session);
    params.delete("show");
    setSearchParams(params, { preventScrollReset: true });
  }

  return (
    <div className="register-toolbar">
      <div className="register-toolbar__day">
        <button type="button" onClick={() => go({ date: addDaysIso(date, -1) })} aria-label="Previous day">
          <ChevronLeft aria-hidden="true" size={22} />
        </button>
        <label className="register-toolbar__date">
          <span>{date === today ? "Today" : formatLongDate(date)}</span>
          <input type="date" value={date} max={today} onChange={(event) => event.target.value && go({ date: event.target.value })} aria-label="Choose a day" />
        </label>
        <button type="button" onClick={() => go({ date: addDaysIso(date, 1) })} disabled={date >= today} aria-label="Next day">
          <ChevronRight aria-hidden="true" size={22} />
        </button>
        {date !== today && (
          <button type="button" className="register-toolbar__today" onClick={() => go({ date: today })}>
            Back to today
          </button>
        )}
      </div>
      <div className="register-toolbar__sessions" role="radiogroup" aria-label="Session">
        {(["morning", "evening"] as const).map((value) => (
          <button key={value} type="button" role="radio" aria-checked={session === value} onClick={() => go({ session: value })}>
            {value === "morning" ? <Sun aria-hidden="true" size={20} /> : <Moon aria-hidden="true" size={20} />}
            {value === "morning" ? "Morning" : "Evening"}
          </button>
        ))}
      </div>
    </div>
  );
}
