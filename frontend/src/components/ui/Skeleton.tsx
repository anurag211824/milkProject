import "./Skeleton.css";

/** Placeholder rows shaped like the content that is loading. */
export function Skeleton({ rows = 5, height = 48, label = "Loading" }: { rows?: number; height?: number; label?: string }) {
  return (
    <div className="ui-skeleton" role="status" aria-label={label}>
      {Array.from({ length: rows }, (_, index) => (
        <span
          key={index}
          className="ui-skeleton__row"
          style={{ "--skeleton-height": `${height}px`, "--skeleton-delay": `${index * 80}ms` }}
        />
      ))}
    </div>
  );
}
