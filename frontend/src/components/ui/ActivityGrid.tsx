import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { dayLong } from "../../lib/dates";
import { layoutWeeks, type ActivityCell, type HeatLevel, type HeatTone } from "./activityGridLayout";
import "./ActivityGrid.css";

export interface LegendItem {
  label: string;
  level?: HeatLevel;
  tone?: HeatTone;
}

export interface ActivityGridProps {
  start: string;
  end: string;
  cells: ReadonlyMap<string, ActivityCell>;
  legend: readonly LegendItem[];
  /** Read out for screen readers, e.g. "Attendance from 1 Dec 2025 to 30 Nov 2026". */
  caption: string;
  emptyLabel?: string;
}

const ROW_LABELS = ["Mon", "", "Wed", "", "Fri", "", ""];

/**
 * GitHub-style activity grid: one square per day, weeks left to right.
 * Tap or click a square to see that day's details below the grid.
 */
export function ActivityGrid({ start, end, cells, legend, caption, emptyLabel = "Nothing recorded" }: ActivityGridProps) {
  const { weeks, months } = useMemo(() => layoutWeeks(start, end), [start, end]);
  const [selected, setSelected] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Newest weeks are on the right; show them first on narrow screens.
    if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth;
  }, [weeks.length]);

  function pick(event: MouseEvent<HTMLDivElement>) {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const date = target.closest<HTMLElement>("[data-date]")?.dataset.date;
    if (date) setSelected(date);
  }

  const detail = selected ? cells.get(selected) : undefined;

  return (
    <figure className="ui-activity-grid">
      <figcaption className="visually-hidden">{caption}</figcaption>
      <div className="ui-activity-grid__scroller" ref={scroller}>
        <div className="ui-activity-grid__board" style={{ "--weeks": weeks.length }} onClick={pick} aria-hidden="true">
          <div className="ui-activity-grid__months">
            {months.map((month) => (
              <span key={`${month.column}-${month.label}`} style={{ "--column": month.column }}>
                {month.label}
              </span>
            ))}
          </div>
          <div className="ui-activity-grid__rows">
            {ROW_LABELS.map((label, index) => (
              <span key={index}>{label}</span>
            ))}
          </div>
          <div className="ui-activity-grid__weeks">
            {weeks.map((week, column) => (
              <div key={column} className="ui-activity-grid__week" style={{ "--column": column }}>
                {week.map((date, row) => {
                  if (!date) return <span key={row} className="ui-activity-grid__cell" data-outside="true" />;
                  const cell = cells.get(date);
                  return (
                    <span
                      key={date}
                      className="ui-activity-grid__cell"
                      data-date={date}
                      data-level={cell?.level ?? 0}
                      data-tone={cell?.tone}
                      data-selected={selected === date || undefined}
                      title={`${dayLong(date)}: ${cell?.label ?? emptyLabel}`}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="ui-activity-grid__footer">
        <p className="ui-activity-grid__detail" aria-live="polite">
          {selected ? (
            <>
              <strong>{dayLong(selected)}</strong> · {detail?.label ?? emptyLabel}
            </>
          ) : (
            "Tap a square to see that day."
          )}
        </p>
        <ul className="ui-activity-grid__legend">
          {legend.map((item) => (
            <li key={item.label}>
              <span className="ui-activity-grid__cell" data-level={item.level ?? 0} data-tone={item.tone} aria-hidden="true" />
              {item.label}
            </li>
          ))}
        </ul>
      </div>
    </figure>
  );
}
