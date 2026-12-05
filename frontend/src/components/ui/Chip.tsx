import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import "./Chip.css";

export type ChipTone = "neutral" | "success" | "warning" | "danger" | "info" | "accent";

/** A status label. Always pair colour with an icon or words, never colour alone. */
export function Chip({ tone = "neutral", icon: Icon, children }: { tone?: ChipTone; icon?: LucideIcon; children: ReactNode }) {
  return (
    <span className={`ui-chip ui-chip--${tone}`}>
      {Icon && <Icon aria-hidden="true" size={14} strokeWidth={2.5} />}
      {children}
    </span>
  );
}
