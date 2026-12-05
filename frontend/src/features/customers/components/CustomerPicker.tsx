import type { Customer } from "@milk/shared";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { SearchBox } from "../../../components/ui/SearchBox";
import { Spinner } from "../../../components/ui/Spinner";
import { customersListQuery } from "../api/customers.queries";
import "./CustomerPicker.css";

/** Type a name or phone number, tap the customer. */
export function CustomerPicker({ onPick, label = "Find the customer" }: { onPick: (customer: Customer) => void; label?: string }) {
  const [search, setSearch] = useState("");
  const results = useQuery(customersListQuery({ search: search || undefined, status: "active", page: 1 }));

  return (
    <div className="customer-picker">
      <SearchBox label={label} placeholder="Name or phone number" value={search} onSearch={setSearch} />
      {results.isPending ? (
        <Spinner label="Searching" />
      ) : (results.data?.rows.length ?? 0) === 0 ? (
        <p className="customer-picker__empty">No active customer found.</p>
      ) : (
        <ul className="customer-picker__list">
          {results.data?.rows.slice(0, 12).map((customer) => (
            <li key={customer.id}>
              <button type="button" onClick={() => onPick(customer)}>
                <span>
                  <strong>{customer.name}</strong>
                  <span className="num">{customer.whatsapp_no} · {customer.address}</span>
                </span>
                <ChevronRight aria-hidden="true" size={20} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
