import { KeyRound } from "lucide-react";
import { useEffect, useRef } from "react";
import { useFetcher } from "react-router";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { describedBy } from "../../../components/ui/describedBy";
import { Field } from "../../../components/ui/Field";
import { PasswordInput } from "../../../components/ui/PasswordInput";
import { useToast } from "../../../components/ui/toastContext";
import { isFailure } from "../../../lib/forms";
import type { profileAction } from "../routes";
import "./ChangePasswordForm.css";

const HINT = "At least 8 characters, with a letter and a number.";

export function ChangePasswordForm() {
  const fetcher = useFetcher<typeof profileAction>();
  const formRef = useRef<HTMLFormElement>(null);
  const toast = useToast();
  const result = fetcher.data;
  const errors = isFailure(result) ? result.fieldErrors : {};
  const busy = fetcher.state !== "idle";

  useEffect(() => {
    if (fetcher.state === "idle" && result?.ok) {
      formRef.current?.reset();
      toast.success(result.message);
    }
  }, [fetcher.state, result, toast]);

  return (
    <fetcher.Form ref={formRef} method="post" action="/profile" className="change-password-form" noValidate>
      {isFailure(result) && Object.keys(errors).length === 0 && <Alert tone="danger" title={result.message} />}
      <Field label="Current password" htmlFor="currentPassword" error={errors.currentPassword}>
        <PasswordInput
          id="currentPassword"
          name="currentPassword"
          autoComplete="current-password"
          invalid={Boolean(errors.currentPassword)}
          aria-describedby={describedBy("currentPassword", errors.currentPassword)}
        />
      </Field>
      <Field label="New password" htmlFor="newPassword" hint={HINT} error={errors.newPassword}>
        <PasswordInput
          id="newPassword"
          name="newPassword"
          autoComplete="new-password"
          invalid={Boolean(errors.newPassword)}
          aria-describedby={describedBy("newPassword", errors.newPassword, HINT)}
        />
      </Field>
      <Field label="Type the new password again" htmlFor="confirmPassword" error={errors.confirmPassword}>
        <PasswordInput
          id="confirmPassword"
          name="confirmPassword"
          autoComplete="new-password"
          invalid={Boolean(errors.confirmPassword)}
          aria-describedby={describedBy("confirmPassword", errors.confirmPassword)}
        />
      </Field>
      <Button type="submit" icon={KeyRound} loading={busy}>
        Change password
      </Button>
    </fetcher.Form>
  );
}
