import type { ExpenseCategory } from "@milk/shared";
import { Package, Pill, Stethoscope, Truck, Wheat, Wrench, Zap, type LucideIcon } from "lucide-react";

export const CATEGORY: Readonly<Record<ExpenseCategory, { label: string; hint: string; icon: LucideIcon }>> = {
  feed: { label: "Feed", hint: "Fodder, concentrate, minerals", icon: Wheat },
  medicine: { label: "Medicine", hint: "Medicines and supplements", icon: Pill },
  vet: { label: "Vet", hint: "Vet visit fees", icon: Stethoscope },
  electricity: { label: "Electricity", hint: "Power bill", icon: Zap },
  transport: { label: "Transport", hint: "Fuel, auto, tempo", icon: Truck },
  maintenance: { label: "Repairs", hint: "Shed, machines, tools", icon: Wrench },
  other: { label: "Other", hint: "Anything else (not salary)", icon: Package },
};

/** Categories that are usually for one cow, so the cow picker is shown. */
export const COW_CATEGORIES: readonly ExpenseCategory[] = ["medicine", "vet", "feed"];
