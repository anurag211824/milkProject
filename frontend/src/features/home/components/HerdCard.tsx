import type { DashboardCowSummary } from "@milk/shared";
import { CalendarClock, ChevronRight, CirclePause, Droplets, HeartPulse, type LucideIcon } from "lucide-react";
import { Link } from "react-router";
import { useCan } from "../../../app/usePermissions";
import { formatLitres } from "../../../lib/format";
import "./HerdCard.css";

type Tone = "success" | "info" | "danger" | "accent" | "neutral";

interface Tile {
  label: string;
  value: number;
  tone: Tone;
  icon: LucideIcon;
  to: string | null;
}

/** The herd at a glance: four tiles to tap through, and each cow's milk a day this month. */
export function HerdCard({ cows }: { cows: DashboardCowSummary }) {
  const can = useCan();
  const cowsPage = can("cows:read") ? "/cows" : null;
  const healthPage = can("cow-health:read") ? "/health" : null;
  const tiles: Tile[] = [
    { label: "Giving milk", value: cows.active, tone: "success", icon: Droplets, to: cowsPage },
    { label: "Dry", value: cows.dry, tone: "info", icon: CirclePause, to: cowsPage },
    { label: "Sick now", value: cows.sick_now, tone: cows.sick_now > 0 ? "danger" : "neutral", icon: HeartPulse, to: healthPage },
    { label: "Checkups this week", value: cows.checkups_due, tone: cows.checkups_due > 0 ? "accent" : "neutral", icon: CalendarClock, to: healthPage && "/health?tab=due" },
  ];
  const best = Math.max(0, ...cows.top_cows.map((cow) => cow.average_per_day));

  return (
    <section className="herd-card" aria-labelledby="dash-cows">
      <header className="herd-card__head">
        <div>
          <h2 id="dash-cows">Herd</h2>
          {/* The dot stays with the words before it, so a wrapped line never starts with "·". */}
          <p className="num herd-card__summary">
            <span>{cows.in_herd} cows on the farm&nbsp;·</span> <span>{formatLitres(cows.litres_today)} today&nbsp;·</span>{" "}
            <span>{formatLitres(cows.litres_yesterday)} yesterday</span>
          </p>
        </div>
        {cowsPage && (
          <Link to={cowsPage} className="herd-card__more" viewTransition>
            All cows <ChevronRight aria-hidden="true" size={16} />
          </Link>
        )}
      </header>

      <ul className="herd-card__tiles">
        {tiles.map((tile) => {
          const body = (
            <>
              <span className="herd-card__icon" aria-hidden="true"><tile.icon size={18} /></span>
              <strong className="num">{tile.value}</strong>
              <span className="herd-card__label">{tile.label}</span>
            </>
          );
          return (
            <li key={tile.label}>
              {tile.to ? (
                <Link to={tile.to} className="herd-card__tile" data-tone={tile.tone} viewTransition>{body}</Link>
              ) : (
                <div className="herd-card__tile" data-tone={tile.tone}>{body}</div>
              )}
            </li>
          );
        })}
      </ul>

      {cows.top_cows.length > 0 && (
        <div className="herd-card__ranking">
          <h3>Milk a day this month</h3>
          <ol className="herd-card__cows">
            {cows.top_cows.map((cow, index) => {
              const share = best > 0 ? Math.round((cow.average_per_day / best) * 100) : 0;
              const body = (
                <>
                  <span className="herd-card__rank num" aria-hidden="true">{index + 1}</span>
                  <span className="herd-card__name">{cow.cow_name}</span>
                  <span className="herd-card__bar" aria-hidden="true">
                    {share > 0 && <span style={{ "--share": share }} />}
                  </span>
                  <span className="herd-card__litres num" data-none={cow.average_per_day === 0 || undefined}>
                    {cow.average_per_day === 0 ? "No milk" : `${formatLitres(cow.average_per_day)} a day`}
                  </span>
                </>
              );
              return (
                <li key={cow.cow_id}>
                  {cowsPage ? (
                    <Link to={`/cows/${cow.cow_id}`} className="herd-card__cow" viewTransition>{body}</Link>
                  ) : (
                    <div className="herd-card__cow">{body}</div>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </section>
  );
}
