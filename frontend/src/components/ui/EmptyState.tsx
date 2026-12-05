import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import "./EmptyState.css";

/** Shown when a list has nothing yet; always offers the next action. */
export function EmptyState({ icon: Icon, title, children, action }: { icon: LucideIcon; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="ui-empty-state">
      <span className="ui-empty-state__icon">
        <Icon aria-hidden="true" size={28} />
      </span>
      <h2>{title}</h2>
      {children && <p>{children}</p>}
      {action && <div className="ui-empty-state__action">{action}</div>}
    </div>
  );
}
