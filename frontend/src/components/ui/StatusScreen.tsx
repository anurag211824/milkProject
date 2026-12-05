import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import "./StatusScreen.css";

/** A full-width message for 403, 404 and unexpected errors, with a clear way forward. */
export function StatusScreen({ icon: Icon, code, title, children, actions }: {
  icon: LucideIcon;
  code?: string;
  title: string;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section className="ui-status-screen">
      <span className="ui-status-screen__icon">
        <Icon aria-hidden="true" size={32} />
      </span>
      {code && <p className="ui-status-screen__code">{code}</p>}
      <h1>{title}</h1>
      {children && <div className="ui-status-screen__body">{children}</div>}
      {actions && <div className="ui-status-screen__actions">{actions}</div>}
    </section>
  );
}
