import { KeyRound } from "lucide-react";
import { Form, Link, useActionData, useNavigation, useSearchParams } from "react-router";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { describedBy } from "../../../components/ui/describedBy";
import { Field } from "../../../components/ui/Field";
import { PasswordInput } from "../../../components/ui/PasswordInput";
import { isFailure } from "../../../lib/forms";
import type { resetPasswordAction } from "../routes";
import "./ResetPasswordPage.css";

const PASSWORD_HINT = "At least 8 characters, with a letter and a number.";

export function ResetPasswordPage() {
  const result = useActionData<typeof resetPasswordAction>();
  const navigation = useNavigation();
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const busy = navigation.state === "submitting";
  const errors = isFailure(result) ? result.fieldErrors : {};

  if (!token) {
    return (
      <section className="reset-password-page">
        <h1>Set a new password</h1>
        <Alert tone="danger" title="This link is incomplete">
          Open the full link from the email, or request a new one.
        </Alert>
        <Link to="/forgot-password" className="reset-password-page__link">
          Request a new link
        </Link>
      </section>
    );
  }

  return (
    <section className="reset-password-page">
      <h1>Set a new password</h1>
      {isFailure(result) && !errors.newPassword && !errors.confirmPassword && (
        <Alert tone="danger" title={result.message}>
          <Link to="/forgot-password">Request a new link</Link>
        </Alert>
      )}
      <Form method="post" className="reset-password-page__form" noValidate>
        <input type="hidden" name="token" value={token} />
        <Field label="New password" htmlFor="newPassword" hint={PASSWORD_HINT} error={errors.newPassword}>
          <PasswordInput
            id="newPassword"
            name="newPassword"
            autoComplete="new-password"
            autoFocus
            required
            invalid={Boolean(errors.newPassword)}
            aria-describedby={describedBy("newPassword", errors.newPassword, PASSWORD_HINT)}
          />
        </Field>
        <Field label="Type it again" htmlFor="confirmPassword" error={errors.confirmPassword}>
          <PasswordInput
            id="confirmPassword"
            name="confirmPassword"
            autoComplete="new-password"
            required
            invalid={Boolean(errors.confirmPassword)}
            aria-describedby={describedBy("confirmPassword", errors.confirmPassword)}
          />
        </Field>
        <Button type="submit" size="lg" block icon={KeyRound} loading={busy}>
          Save new password
        </Button>
      </Form>
    </section>
  );
}
