import { ROLE_LABELS } from "@milk/shared";
import { LogOut, Milk, Plus } from "lucide-react";
import { useEffect } from "react";
import { Form, Link, NavLink, Outlet, ScrollRestoration, useLocation, useNavigate, useNavigation, useRouteLoaderData } from "react-router";
import { onSessionEnded } from "../../lib/session";
import type { appLoader } from "../appLoader";
import { NAV_GROUP_LABELS, NAV_GROUPS, navItemsFor } from "../navigation";
import { MobileTabBar } from "./MobileTabBar";
import "./AppShell.css";

/** Signed-in frame: sidebar on desktop, top bar plus bottom tabs on phones. */
export function AppShell() {
  const session = useRouteLoaderData<typeof appLoader>("app");
  const navigation = useNavigation();
  const navigate = useNavigate();
  const items = navItemsFor(session?.permissions ?? []);
  const location = useLocation();
  const showAddEntry = (session?.permissions.includes("daily-entries:write") ?? false) && location.pathname !== "/register";

  useEffect(
    () => onSessionEnded(() => void navigate("/login?expired=1", { replace: true })),
    [navigate],
  );

  return (
    <div className="app-shell">
      <a href="#main" className="app-shell__skip">
        Skip to content
      </a>
      <div className="app-shell__progress" data-active={navigation.state !== "idle" || undefined} aria-hidden="true" />

      <aside className="app-shell__sidebar">
        <NavLink to="/" className="app-shell__brand" viewTransition>
          <Milk aria-hidden="true" size={26} />
          <span>Milk Business</span>
        </NavLink>
        <nav aria-label="Main" className="app-shell__navgroups">
          {NAV_GROUPS.map((group) => {
            const inGroup = items.filter((item) => item.group === group);
            if (inGroup.length === 0) return null;
            return (
              <div key={group} className="app-shell__navgroup">
                <p className="app-shell__navgroup-title">{NAV_GROUP_LABELS[group]}</p>
                <ul className="app-shell__nav">
                  {inGroup.map((item) => (
                    <li key={item.to}>
                      <NavLink to={item.to} end={item.to === "/"} className="app-shell__nav-link" viewTransition>
                        <item.icon aria-hidden="true" size={20} />
                        <span>{item.label}</span>
                      </NavLink>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </nav>
        {session && (
          <div className="app-shell__user">
            <div>
              <p className="app-shell__user-name">{session.user.name}</p>
              <p className="app-shell__user-role">{ROLE_LABELS[session.user.role]}</p>
            </div>
            <Form method="post" action="/logout">
              <button type="submit" className="app-shell__signout" aria-label="Sign out">
                <LogOut aria-hidden="true" size={20} />
              </button>
            </Form>
          </div>
        )}
      </aside>

      <header className="app-shell__topbar">
        <NavLink to="/" className="app-shell__brand" viewTransition>
          <Milk aria-hidden="true" size={24} />
          <span>Milk Business</span>
        </NavLink>
        {session && <span className="app-shell__topbar-user">{session.user.name.split(" ")[0]}</span>}
      </header>

      <main id="main" className="app-shell__main" tabIndex={-1}>
        <Outlet />
      </main>

      {showAddEntry && (
        <Link to="/register" className="app-shell__fab" viewTransition aria-label="Enter milk in the daily register">
          <Plus aria-hidden="true" size={26} strokeWidth={2.5} />
          <span>Enter milk</span>
        </Link>
      )}
      <MobileTabBar items={items} />
      <ScrollRestoration />
    </div>
  );
}
