import { Link, useSearchParams } from "react-router";
import "./LinkTabs.css";

export interface TabItem<V extends string> {
  value: V;
  label: string;
}

/** Tabs kept in the URL (?tab=), so back/forward and shared links land on the same tab. */
export function LinkTabs<V extends string>({ tabs, current, param = "tab", label }: {
  tabs: readonly TabItem<V>[];
  current: V;
  param?: string;
  label: string;
}) {
  const [searchParams] = useSearchParams();
  return (
    <nav className="ui-link-tabs" aria-label={label}>
      {tabs.map((tab) => {
        const next = new URLSearchParams(searchParams);
        next.set(param, tab.value);
        next.delete("page");
        return (
          <Link
            key={tab.value}
            to={{ search: next.toString() }}
            replace
            preventScrollReset
            className="ui-link-tabs__tab"
            aria-current={tab.value === current ? "page" : undefined}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
