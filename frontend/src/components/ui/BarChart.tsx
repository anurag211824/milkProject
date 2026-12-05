import { useId, useState } from "react";
import "./BarChart.css";

export interface BarPoint {
  /** YYYY-MM-DD */
  date: string;
  value: number;
}

const DAY = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const dayLabel = (iso: string) => DAY.format(new Date(`${iso}T00:00:00Z`));

/**
 * One series of daily bars (thin, rounded tops, 2px gaps) with a hover/tap tooltip.
 * A single series needs no legend: the title names it. A hidden table carries the same numbers.
 */
export function BarChart({ title, points, format, emptyLabel = "Nothing recorded in these days" }: {
  title: string;
  points: readonly BarPoint[];
  format: (value: number) => string;
  emptyLabel?: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const id = useId();
  const max = Math.max(0, ...points.map((p) => p.value));
  const total = points.reduce((t, p) => t + p.value, 0);
  const first = points[0];
  const last = points[points.length - 1];
  const shown = active === null ? null : points[active];

  return (
    <figure className="ui-bar-chart" aria-labelledby={`${id}-title`}>
      <figcaption className="ui-bar-chart__head">
        <span id={`${id}-title`} className="ui-bar-chart__title">{title}</span>
        <span className="ui-bar-chart__readout num" aria-live="polite">
          {shown ? `${dayLabel(shown.date)}: ${format(shown.value)}` : `Total ${format(total)}`}
        </span>
      </figcaption>
      {max === 0 ? (
        <p className="ui-bar-chart__empty">{emptyLabel}</p>
      ) : (
        <div className="ui-bar-chart__plot">
          <span className="ui-bar-chart__max num" aria-hidden="true">{format(max)}</span>
          <div className="ui-bar-chart__bars" aria-hidden="true" onMouseLeave={() => setActive(null)}>
            {points.map((point, index) => (
              <span
                key={point.date}
                className="ui-bar-chart__slot"
                data-active={active === index || undefined}
                onMouseEnter={() => setActive(index)}
                onClick={() => setActive(active === index ? null : index)}
              >
                <span className="ui-bar-chart__bar" style={{ blockSize: `${(point.value / max) * 100}%` }} />
              </span>
            ))}
          </div>
          {first && last && (
            <span className="ui-bar-chart__axis" aria-hidden="true">
              <span>{dayLabel(first.date)}</span>
              <span>{dayLabel(last.date)}</span>
            </span>
          )}
        </div>
      )}
      <table className="visually-hidden">
        <caption>{title}</caption>
        <tbody>
          {points.map((point) => (
            <tr key={point.date}>
              <th scope="row">{dayLabel(point.date)}</th>
              <td>{format(point.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
