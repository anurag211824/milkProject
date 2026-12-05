import { Milk } from "lucide-react";
import { Spinner } from "../../components/ui/Spinner";
import "./AppLoading.css";

/** HydrateFallback: shown while the first screen's data loads. */
export function AppLoading() {
  return (
    <div className="app-loading">
      <Milk aria-hidden="true" size={40} />
      <Spinner size={24} label="Opening Milk Business" />
    </div>
  );
}
