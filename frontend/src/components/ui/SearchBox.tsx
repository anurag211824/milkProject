import { Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import "./Field.css";
import "./SearchBox.css";

export interface SearchBoxProps {
  value: string;
  onSearch: (value: string) => void;
  label: string;
  placeholder?: string;
}

/** Debounced search. Press "/" anywhere to jump into it. */
export function SearchBox({ value, onSearch, label, placeholder }: SearchBoxProps) {
  const [draft, setDraft] = useState(value);
  const [syncedValue, setSyncedValue] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);
  const latest = useRef(onSearch);

  // When the URL changes from outside (back button, a link), show that value.
  if (value !== syncedValue) {
    setSyncedValue(value);
    if (value !== draft.trim()) setDraft(value);
  }

  useEffect(() => {
    latest.current = onSearch;
  });

  useEffect(() => {
    if (draft.trim() === value) return;
    const timer = window.setTimeout(() => latest.current(draft.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [draft, value]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target;
      const typing = target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
      if (event.key === "/" && !typing) {
        event.preventDefault();
        inputRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="ui-search-box" role="search">
      <Search aria-hidden="true" size={18} className="ui-search-box__icon" />
      <input
        ref={inputRef}
        type="search"
        className="ui-input"
        aria-label={label}
        placeholder={placeholder ?? label}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
      />
      {draft && (
        <button type="button" className="ui-search-box__clear" onClick={() => setDraft("")} aria-label="Clear search">
          <X aria-hidden="true" size={18} />
        </button>
      )}
    </div>
  );
}
