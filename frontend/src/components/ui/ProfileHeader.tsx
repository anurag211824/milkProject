import type { ReactNode } from "react";
import "./ProfileHeader.css";

export interface ProfileFact {
  label: string;
  value: ReactNode;
}

function initials(name: string): string {
  const parts = name.replace(/^(dr|mr|mrs|ms)\.?\s+/i, "").split(/\s+/).filter(Boolean);
  return `${parts[0]?.[0] ?? ""}${parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : ""}`.toUpperCase();
}

/** Person header: initials badge, name, status chips, key facts, and actions. */
export function ProfileHeader({ name, chips, facts, actions }: {
  name: string;
  chips?: ReactNode;
  facts: readonly ProfileFact[];
  actions?: ReactNode;
}) {
  return (
    <header className="ui-profile-header">
      <span className="ui-profile-header__avatar" aria-hidden="true">
        {initials(name)}
      </span>
      <div className="ui-profile-header__main">
        <h1>{name}</h1>
        {chips && <div className="ui-profile-header__chips">{chips}</div>}
        <dl className="ui-profile-header__facts">
          {facts.map((fact) => (
            <div key={fact.label}>
              <dt>{fact.label}</dt>
              <dd>{fact.value}</dd>
            </div>
          ))}
        </dl>
      </div>
      {actions && <div className="ui-profile-header__actions">{actions}</div>}
    </header>
  );
}
