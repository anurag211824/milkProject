import { LoaderCircle } from "lucide-react";
import "./Spinner.css";

export function Spinner({ size = 20, label }: { size?: number; label?: string }) {
  return (
    <span className="ui-spinner" role={label ? "status" : undefined}>
      <LoaderCircle aria-hidden="true" size={size} />
      {label && <span className="visually-hidden">{label}</span>}
    </span>
  );
}
