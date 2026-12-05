import type { CowStatus, HealthStatus } from "@milk/shared";
import { Ban, CircleCheck, HeartPulse, Moon, Skull, Stethoscope } from "lucide-react";
import { Chip } from "../../../components/ui/Chip";

const STATUS = {
  active: { label: "Giving milk", tone: "success", icon: CircleCheck },
  dry: { label: "Dry", tone: "info", icon: Moon },
  sold: { label: "Sold", tone: "neutral", icon: Ban },
  dead: { label: "Dead", tone: "neutral", icon: Skull },
} as const;

export function CowStatusChip({ status }: { status: CowStatus }) {
  const item = STATUS[status];
  return <Chip tone={item.tone} icon={item.icon}>{item.label}</Chip>;
}

const HEALTH = {
  healthy: { label: "Healthy", tone: "success" },
  recovered: { label: "Recovered", tone: "success" },
  sick: { label: "Sick", tone: "danger" },
  under_treatment: { label: "Under treatment", tone: "warning" },
} as const;

export function HealthChip({ status }: { status: HealthStatus | null }) {
  if (!status) return null;
  const item = HEALTH[status];
  return <Chip tone={item.tone} icon={status === "sick" || status === "under_treatment" ? Stethoscope : HeartPulse}>{item.label}</Chip>;
}
