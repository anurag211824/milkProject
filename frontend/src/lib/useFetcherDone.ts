import { useEffect, useRef } from "react";
import type { FormResult } from "./forms";

/** Calls onSuccess once when a fetcher finishes with { ok: true } (for closing dialogs and toasting). */
export function useFetcherDone<T>(state: "idle" | "loading" | "submitting", data: FormResult<T> | undefined, onSuccess: (message: string) => void): void {
  const callback = useRef(onSuccess);
  const handled = useRef<unknown>(null);

  useEffect(() => {
    callback.current = onSuccess;
  });

  useEffect(() => {
    if (state === "idle" && data?.ok && handled.current !== data) {
      handled.current = data;
      callback.current(data.message);
    }
  }, [state, data]);
}
