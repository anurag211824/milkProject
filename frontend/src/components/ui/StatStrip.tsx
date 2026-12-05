import "./StatStrip.css";

export interface Stat {
  label: string;
  value: string;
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
        </div>
      ))}
    </dl>
  );
}
