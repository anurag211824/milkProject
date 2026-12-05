import { ChevronRight, Moon, Plus, Sun } from "lucide-react";
import { Link, useLoaderData, useRouteLoaderData } from "react-router";
import type { appLoader } from "../../../app/appLoader";
import { navItemsFor } from "../../../app/navigation";
import { ButtonLink } from "../../../components/ui/Button";
import { Chip } from "../../../components/ui/Chip";
import { currentSession, formatLongDate, todayIso } from "../../../lib/format";
import { TodayDashboard } from "../components/TodayDashboard";
import type { homeLoader } from "../routes";
import "./HomePage.css";

/** The first screen after signing in: today's date and session, today's numbers (for managers), then one big tile per task. */
export function HomePage() {
  const session = useRouteLoaderData<typeof appLoader>("app");
  const { dashboard, money, reports } = useLoaderData<typeof homeLoader>();
  const tasks = navItemsFor(session?.permissions ?? []).filter((item) => item.task);
  const sessionNow = currentSession();
  const firstName = session?.user.name.split(" ")[0] ?? "";
  // Without the dashboard, the register is already the first tile below.
  const canEnterMilk = session?.permissions.includes("daily-entries:write") ?? false;

  return (
    <div className="home-page">
      <header className="home-page__today">
        <p className="home-page__date">{formatLongDate(todayIso())}</p>
        <Chip tone={sessionNow === "morning" ? "accent" : "info"} icon={sessionNow === "morning" ? Sun : Moon}>
          {sessionNow === "morning" ? "Morning session" : "Evening session"}
        </Chip>
      </header>

      {dashboard && (
        <>
          <h1 className="home-page__title">{firstName ? `Namaste, ${firstName}` : "Today"}</h1>
          {canEnterMilk && (
            <ButtonLink to="/register" variant="primary" size="lg" icon={Plus} className="home-page__enter">
              Enter milk
            </ButtonLink>
          )}
          <TodayDashboard money={money} reports={reports} />
        </>
      )}

      {dashboard ? <h2 className="home-page__subtitle">Go to</h2> : <h1 className="home-page__title">What do you want to do?</h1>}

      <ul className="home-page__tasks">
        {tasks.map((task, index) => (
          <li key={task.to} style={{ "--tile-index": index }}>
            <Link to={task.to} className="home-page__task" viewTransition>
              <span className="home-page__task-icon">
                <task.icon aria-hidden="true" size={26} />
              </span>
              <span className="home-page__task-text">
                <span className="home-page__task-label">{task.label}</span>
                <span className="home-page__task-description">{task.description}</span>
              </span>
              <ChevronRight aria-hidden="true" size={22} className="home-page__task-arrow" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
