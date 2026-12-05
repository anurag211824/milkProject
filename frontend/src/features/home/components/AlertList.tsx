import type { DashboardAlert } from "@milk/shared";
import { AlertTriangle, ChevronRight, CircleCheck, Info, OctagonAlert } from "lucide-react";
import { Link } from "react-router";
import "./AlertList.css";

const ICON = { info: Info, warning: AlertTriangle, danger: OctagonAlert } as const;

/** What still needs doing today, most serious first. Each row opens the screen that fixes it. */
export function AlertList({ alerts }: { alerts: readonly DashboardAlert[] }) {
  if (alerts.length === 0) {
    return (
      <p className="alert-list__clear">
        <CircleCheck aria-hidden="true" size={20} /> All caught up for now.
      </p>
    );
  }
  const order = { danger: 0, warning: 1, info: 2 } as const;
  const sorted = [...alerts].sort((a, b) => order[a.tone] - order[b.tone]);
  return (
    <ul className="alert-list">
      {sorted.map((alert) => {
        const Icon = ICON[alert.tone];
        return (
          <li key={`${alert.kind}-${alert.message}`}>
            <Link to={alert.link} className="alert-list__item" data-tone={alert.tone}>
              <Icon aria-hidden="true" size={20} />
              <span>{alert.message}</span>
              <ChevronRight aria-hidden="true" size={18} className="alert-list__arrow" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
