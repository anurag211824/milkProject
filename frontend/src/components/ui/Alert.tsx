import { CircleAlert, CircleCheck, Info } from "lucide-react";
import type { ReactNode } from "react";
import "./Alert.css";

type Tone = "danger" | "success" | "info";
const ICONS = { danger: CircleAlert, success: CircleCheck, info: Info } as const;

/** An inline message banner. Errors are announced to screen readers. */
export function Alert({ tone = "info", title, children }: { tone?: Tone; title?: string; children?: ReactNode }) {
  const Icon = ICONS[tone];
  return (
    <div className={`ui-alert ui-alert--${tone}`} role={tone === "danger" ? "alert" : "status"}>
      <Icon aria-hidden="true" size={20} />
      <div>
        {title && <p className="ui-alert__title">{title}</p>}
        {children && <div className="ui-alert__body">{children}</div>}
      </div>
    </div>
  );
}
