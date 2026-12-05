import type { Session, StockDay } from "@milk/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Moon, RefreshCw, Save, Sun, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Button } from "../../../components/ui/Button";
import { Stepper } from "../../../components/ui/Stepper";
import { useToast } from "../../../components/ui/toastContext";
import { toApiError } from "../../../lib/apiError";
import { formatLitres } from "../../../lib/format";
import { createStock, fetchStockDay, stockKeys, updateStock } from "../api/stock.api";
import "./SessionStockCard.css";

/**
 * Milked (from milking) − given to customers (from the register) − wasted = left over.
 * Milked and given fill in by themselves as those are saved; only wasted milk is typed here.
 */
export function SessionStockCard({ date, session, part, canWrite }: { date: string; session: Session; part: StockDay["morning"]; canWrite: boolean }) {
  const saved = part.stock;
  const savedWasted = saved?.milk_wasted ?? 0;
  const [wasted, setWasted] = useState(savedWasted);
  // Someone else saved wasted milk for this session: show their figure.
  const [shownWasted, setShownWasted] = useState(savedWasted);
  if (savedWasted !== shownWasted) {
    setShownWasted(savedWasted);
    setWasted(savedWasted);
  }
  const queryClient = useQueryClient();
  const toast = useToast();
  const produced = saved?.milk_produced ?? part.recorded.produced;
  const sold = saved?.milk_sold ?? part.recorded.sold;
  const left = Math.round((produced - sold - wasted) * 1000) / 1000;
  // Only stock saved before it filled in by itself can disagree with the records.
  const differs = saved !== null && (saved.milk_produced !== part.recorded.produced || saved.milk_sold !== part.recorded.sold);
  const state = differs ? "check" : produced > 0 || sold > 0 ? "ok" : "none";
  const name = session === "morning" ? "Morning" : "Evening";

  const save = useMutation({
    mutationFn: async (useRecorded: boolean) => {
      const changes = useRecorded ? { use_recorded_figures: true, milk_wasted: wasted } : { milk_wasted: wasted };
      if (saved) return updateStock(saved.id, changes);
      try {
        return await createStock({ stock_date: date, session, milk_wasted: wasted });
      } catch (error) {
        // Milking or the register filled this session in a moment ago: update that instead.
        const latest = toApiError(error).status === 409 ? (await fetchStockDay(date))[session].stock : null;
        if (!latest) throw error;
        return updateStock(latest.id, changes);
      }
    },
    onSuccess: async (_stock, useRecorded) => {
      await queryClient.invalidateQueries({ queryKey: stockKeys.all });
      toast.success(useRecorded ? `${name} stock now matches the records` : `${name} wasted milk saved`);
    },
    onError: (error) => toast.error(toApiError(error).message),
  });

  return (
    <section className="session-stock" aria-labelledby={`stock-${session}`}>
      <h2 id={`stock-${session}`}>
        {session === "morning" ? <Sun aria-hidden="true" size={20} /> : <Moon aria-hidden="true" size={20} />}
        {name}
        <span className="session-stock__state" data-state={state}>
          {state === "check" ? "Needs a check" : state === "ok" ? "Up to date" : "Nothing recorded yet"}
        </span>
      </h2>
      <dl className="session-stock__sum">
        <div><dt>Milked</dt><dd className="num">{formatLitres(produced)}</dd></div>
        <div><dt>− Given to customers</dt><dd className="num">{formatLitres(sold)}</dd></div>
        <div>
          <dt>− Wasted</dt>
          <dd>{canWrite ? <Stepper label="Wasted litres" value={wasted} step={0.5} max={500} onChange={setWasted} /> : <span className="num">{formatLitres(wasted)}</span>}</dd>
        </div>
        <div className="session-stock__left" data-negative={left < 0 || undefined}><dt>= Left over</dt><dd className="num">{formatLitres(left)}</dd></div>
      </dl>
      {differs && (
        <p className="session-stock__warning">
          <TriangleAlert aria-hidden="true" size={18} />
          Records now say {formatLitres(part.recorded.produced)} milked and {formatLitres(part.recorded.sold)} given.
        </p>
      )}
      {canWrite && (differs || wasted !== savedWasted) && (
        <div className="session-stock__actions">
          {differs && <Button variant="secondary" icon={RefreshCw} loading={save.isPending && save.variables} onClick={() => save.mutate(true)}>Use the records</Button>}
          {wasted !== savedWasted && <Button icon={Save} loading={save.isPending && !save.variables} onClick={() => save.mutate(false)}>Save wasted milk</Button>}
        </div>
      )}
    </section>
  );
}
