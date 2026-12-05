import { CircleAlert, CircleCheck, X } from "lucide-react";
import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { ToastContext, type ToastApi } from "./toastContext";
import "./Toast.css";

type ToastTone = "success" | "danger";

interface ToastItem {
  id: number;
  tone: ToastTone;
  message: string;
}

/** Short confirmations that slide in, stack, and disappear after a few seconds. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const push = useCallback(
    (tone: ToastTone, message: string) => {
      const id = nextId.current;
      nextId.current += 1;
      setItems((current) => [...current.slice(-2), { id, tone, message }]);
      window.setTimeout(() => dismiss(id), tone === "danger" ? 7000 : 4000);
    },
    [dismiss],
  );

  const api = useMemo<ToastApi>(
    () => ({ success: (message) => push("success", message), error: (message) => push("danger", message) }),
    [push],
  );

  return (
    <ToastContext value={api}>
      {children}
      <div className="ui-toasts" aria-live="polite" aria-relevant="additions">
        {items.map((item) => (
          <div key={item.id} className={`ui-toast ui-toast--${item.tone}`} role={item.tone === "danger" ? "alert" : "status"}>
            {item.tone === "success" ? <CircleCheck aria-hidden="true" size={20} /> : <CircleAlert aria-hidden="true" size={20} />}
            <p>{item.message}</p>
            <button type="button" className="ui-toast__close" onClick={() => dismiss(item.id)} aria-label="Dismiss message">
              <X aria-hidden="true" size={18} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext>
  );
}
