import { Milk } from "lucide-react";
import { Outlet } from "react-router";
import "./AuthLayout.css";

/** Sign-in screens: a calm brand panel on wide screens, just the form on phones. */
export function AuthLayout() {
  return (
    <div className="auth-layout">
      <aside className="auth-layout__brand" aria-hidden="true">
        <div className="auth-layout__mark">
          <Milk size={32} />
          <span>Milk Business</span>
        </div>
        <p className="auth-layout__quote">Every litre counted, every rupee accounted for.</p>
        <ul className="auth-layout__points">
          <li>Morning and evening entries in a few taps</li>
          <li>Bills and WhatsApp reminders without paperwork</li>
          <li>Herd, staff and costs in one place</li>
        </ul>
      </aside>
      <main className="auth-layout__main">
        <div className="auth-layout__mobile-mark">
          <Milk aria-hidden="true" size={26} />
          <span>Milk Business</span>
        </div>
        <div className="auth-layout__card">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
