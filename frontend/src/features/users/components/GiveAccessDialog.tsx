import type { SystemUser } from "@milk/shared";
import { KeyRound, RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useFetcher } from "react-router";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { describedBy } from "../../../components/ui/describedBy";
import { Field } from "../../../components/ui/Field";
import { TextInput } from "../../../components/ui/TextInput";
import { isFailure } from "../../../lib/forms";
import type { usersAction } from "../routes";
import { suggestPassword } from "./passwordIdeas";
import "./GiveAccessDialog.css";

const PASSWORD_HINT = "Tell this password to the employee. They can change it later in My account.";

/** Give a login (or a new password) to one staff member. The form opens pre-filled. */
export function GiveAccessDialog({ user, onDone }: { user: SystemUser; onDone: (message: string) => void }) {
  const fetcher = useFetcher<typeof usersAction>();
  const [password, setPassword] = useState(suggestPassword);
  const result = fetcher.data;
  const errors = isFailure(result) ? result.fieldErrors : {};
  const isReset = user.has_login;
  const done = useRef(onDone);

  useEffect(() => {
    done.current = onDone;
  });

  useEffect(() => {
    if (fetcher.state === "idle" && result?.ok) {
      done.current(isReset ? `New password saved for ${user.name}` : result.message);
    }
  }, [fetcher.state, result, isReset, user.name]);

  return (
    <Dialog
      open
      title={isReset ? `New password for ${user.name}` : `Let ${user.name} sign in`}
      description={isReset ? "Their old password stops working, and they are signed out on every phone." : undefined}
      onClose={() => onDone("")}
    >
      <fetcher.Form method="post" action="/users" className="give-access-dialog" noValidate>
        <input type="hidden" name="intent" value="enable" />
        <input type="hidden" name="id" value={user.id} />
        {isFailure(result) && Object.keys(errors).length === 0 && <Alert tone="danger" title={result.message} />}
        <Field label="Email" htmlFor="access-email" hint="They sign in with this email." error={errors.email}>
          <TextInput
            id="access-email"
            name="email"
            type="email"
            inputMode="email"
            defaultValue={user.email ?? ""}
            autoFocus={!user.email}
            invalid={Boolean(errors.email)}
            aria-describedby={describedBy("access-email", errors.email, "They sign in with this email.")}
          />
        </Field>
        <Field label="Password" htmlFor="access-password" hint={PASSWORD_HINT} error={errors.password}>
          <div className="give-access-dialog__password">
            <TextInput
              id="access-password"
              name="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="off"
              spellCheck={false}
              className="num"
              invalid={Boolean(errors.password)}
              aria-describedby={describedBy("access-password", errors.password, PASSWORD_HINT)}
            />
            <Button variant="secondary" icon={RefreshCw} onClick={() => setPassword(suggestPassword())}>
              New
            </Button>
          </div>
        </Field>
        <div className="give-access-dialog__actions">
          <Button variant="secondary" onClick={() => onDone("")} disabled={fetcher.state !== "idle"}>
            Cancel
          </Button>
          <Button type="submit" icon={KeyRound} loading={fetcher.state !== "idle"}>
            {isReset ? "Save new password" : "Give login"}
          </Button>
        </div>
      </fetcher.Form>
    </Dialog>
  );
}
