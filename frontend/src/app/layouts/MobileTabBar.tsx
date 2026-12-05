import { LogOut, Menu } from "lucide-react";
import { useState } from "react";
import { Form, NavLink } from "react-router";
import { Dialog } from "../../components/ui/Dialog";
import type { NavItem } from "../navigation";
import "./MobileTabBar.css";

const VISIBLE_TABS = 4;

/** Phone navigation: the first tabs are always one tap away; the rest live under "More". */
export function MobileTabBar({ items }: { items: readonly NavItem[] }) {
  const [moreOpen, setMoreOpen] = useState(false);
  const overflow = items.length > VISIBLE_TABS + 1;
  const tabs = overflow ? items.slice(0, VISIBLE_TABS) : items;
  const rest = overflow ? items.slice(VISIBLE_TABS) : [];

  return (
    <>
      <nav className="mobile-tab-bar" aria-label="Main">
        {tabs.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.to === "/"} className="mobile-tab-bar__tab" viewTransition>
            <item.icon aria-hidden="true" size={22} />
            <span>{item.tabLabel ?? item.label}</span>
          </NavLink>
        ))}
        {overflow && (
          <button type="button" className="mobile-tab-bar__tab" onClick={() => setMoreOpen(true)} aria-haspopup="dialog">
            <Menu aria-hidden="true" size={22} />
            <span>More</span>
          </button>
        )}
      </nav>
      <Dialog open={moreOpen} title="More" onClose={() => setMoreOpen(false)}>
        <ul className="mobile-tab-bar__more">
          {rest.map((item) => (
            <li key={item.to}>
              <NavLink to={item.to} onClick={() => setMoreOpen(false)} viewTransition>
                <item.icon aria-hidden="true" size={20} />
                <span>{item.label}</span>
              </NavLink>
            </li>
          ))}
          <li>
            <Form method="post" action="/logout">
              <button type="submit">
                <LogOut aria-hidden="true" size={20} />
                <span>Sign out</span>
              </button>
            </Form>
          </li>
        </ul>
      </Dialog>
    </>
  );
}
