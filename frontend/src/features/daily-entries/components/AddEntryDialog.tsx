import type { Plan, Session } from "@milk/shared";
import { useQuery } from "@tanstack/react-query";
import { Save } from "lucide-react";
import { useState } from "react";
import { useFetcher } from "react-router";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { SearchBox } from "../../../components/ui/SearchBox";
import { Spinner } from "../../../components/ui/Spinner";
import { Stepper } from "../../../components/ui/Stepper";
import { formatLitres, formatMoney } from "../../../lib/format";
import { isFailure } from "../../../lib/forms";
import { useFetcherDone } from "../../../lib/useFetcherDone";
import { searchPlans } from "../api/entries.api";
import type { registerAction } from "../routes";
import "./EntryDialogs.css";

/** For someone not in this session's list (for example an occasional buyer): find them, set litres, save. */
export function AddEntryDialog({ date, session, exclude, onDone }: {
  date: string;
  session: Session;
  exclude: ReadonlySet<number>;
  onDone: (message: string) => void;
}) {
  const fetcher = useFetcher<typeof registerAction>();
  const [search, setSearch] = useState("");
  const [chosen, setChosen] = useState<Plan | null>(null);
  const [quantity, setQuantity] = useState(1);
  const results = useQuery({ queryKey: ["entries", "plan-search", date, search], queryFn: () => searchPlans(date, search) });
  useFetcherDone(fetcher.state, fetcher.data, onDone);
  const options = (results.data ?? []).filter((plan) => !exclude.has(plan.customer_id));

  function choose(plan: Plan) {
    setChosen(plan);
    const usual = session === "morning" ? plan.morning_qty : plan.evening_qty;
    setQuantity(usual > 0 ? usual : 0.5);
  }

  return (
    <Dialog open title="Add someone else" description="Only customers with a milk plan on this day are listed." onClose={() => onDone("")}>
      <div className="entry-dialog">
        {isFailure(fetcher.data) && <Alert tone="danger" title={fetcher.data.message} />}
        <SearchBox label="Find customer" placeholder="Name or phone" value={search} onSearch={setSearch} />
        {results.isPending ? (
          <Spinner label="Searching" />
        ) : options.length === 0 ? (
          <p className="entry-dialog__empty">Nobody else found. Customers need a milk plan for this day.</p>
        ) : (
          <ul className="entry-dialog__results">
            {options.map((plan) => (
              <li key={plan.id}>
                <button type="button" aria-pressed={chosen?.id === plan.id} onClick={() => choose(plan)}>
                  <strong>{plan.customer_name}</strong>
                  <span>{formatMoney(plan.price_agreed)}/L · {plan.is_home_delivery ? "Home" : "Pickup"}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {chosen && (
          <div className="entry-dialog__quantity">
            <Stepper label={`${chosen.customer_name} litres`} value={quantity} onChange={setQuantity} />
            <span className="num">≈ {formatMoney(Math.round(quantity * chosen.price_agreed * 100) / 100)} for {formatLitres(quantity)}</span>
          </div>
        )}
        <div className="entry-dialog__actions">
          <Button variant="secondary" onClick={() => onDone("")}>Cancel</Button>
          <Button
            icon={Save}
            disabled={!chosen || quantity <= 0}
            loading={fetcher.state !== "idle"}
            onClick={() =>
              chosen &&
              void fetcher.submit(
                { intent: "add", entry: { customer_id: chosen.customer_id, entry_date: date, session, milk_quantity: quantity } },
                { method: "post", encType: "application/json" },
              )
            }
          >
            Save
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
