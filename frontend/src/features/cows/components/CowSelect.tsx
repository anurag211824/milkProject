import { useQuery } from "@tanstack/react-query";
import type { SelectHTMLAttributes } from "react";
import { Select } from "../../../components/ui/Select";
import { herdOptionsQuery } from "../api/cows.api";

/** A dropdown of cows on the farm. An optional first choice covers "the whole herd". */
export function CowSelect({ herdLabel, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { herdLabel?: string; invalid?: boolean }) {
  const cows = useQuery(herdOptionsQuery());
  const options = (cows.data?.rows ?? []).map((cow) => ({ value: String(cow.id), label: `${cow.name} (${cow.breed})` }));
  return <Select options={options} placeholder={herdLabel ?? "Choose a cow"} {...rest} />;
}
