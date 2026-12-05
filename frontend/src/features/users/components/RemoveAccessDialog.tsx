import type { SystemUser } from "@milk/shared";
import { useEffect, useRef } from "react";
import { useFetcher } from "react-router";
import { Alert } from "../../../components/ui/Alert";
import { ConfirmDialog } from "../../../components/ui/ConfirmDialog";
import { isFailure } from "../../../lib/forms";
import type { usersAction } from "../routes";

/** Confirms before taking away someone's login (they are signed out everywhere). */
export function RemoveAccessDialog({ user, onDone }: { user: SystemUser; onDone: (message: string) => void }) {
  const fetcher = useFetcher<typeof usersAction>();
  const result = fetcher.data;
  const done = useRef(onDone);

  useEffect(() => {
    done.current = onDone;
  });

  useEffect(() => {
    if (fetcher.state === "idle" && result?.ok) done.current(result.message);
  }, [fetcher.state, result]);

  return (
    <ConfirmDialog
      open
      title={`Remove ${user.name}'s login?`}
      confirmLabel="Remove login"
      busy={fetcher.state !== "idle"}
      onCancel={() => onDone("")}
      onConfirm={() => void fetcher.submit({ intent: "disable", id: user.id }, { method: "post", action: "/users" })}
    >
      <p>They will be signed out on every phone and computer. You can give them a login again later.</p>
      {isFailure(result) && <Alert tone="danger" title={result.message} />}
    </ConfirmDialog>
  );
}
