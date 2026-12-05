import "./StatStrip.css";

export interface Stat {
  label: string;
  value: string;
  /** A short line under the value, for example "to 12 customers". */
  note?: string;
  tone?: "default" | "success" | "danger" | "info" | "accent";
}

/** One row of key numbers separated by rules (not a row of identical cards). */
export function StatStrip({ stats, label }: { stats: readonly Stat[]; label: string }) {
  return (
    <dl className="ui-stat-strip" aria-label={label}>
      {stats.map((stat) => (
        <div key={stat.label} data-tone={stat.tone ?? "default"}>
          <dt>{stat.label}</dt>
          <dd className="num">{stat.value}</dd>
          {stat.note && <dd className="ui-stat-strip__note">{stat.note}</dd>}
        </div>
      ))}
    </dl>
  );
}
