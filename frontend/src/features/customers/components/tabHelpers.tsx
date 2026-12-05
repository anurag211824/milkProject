import { useSearchParams } from "react-router";
import { formatMoney } from "../../../lib/format";

/** Moves a customer tab's list to another page (kept in the URL). */
export function usePageSetter(): (page: number) => void {
  const [searchParams, setSearchParams] = useSearchParams();
  return (page: number) => {
    const next = new URLSearchParams(searchParams);
    next.set("page", String(page));
    setSearchParams(next);
  };
}

export function moneyCell(value: number) {
  return <span className="num">{formatMoney(value)}</span>;
}
