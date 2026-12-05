import { ArrowLeft, Send } from "lucide-react";
import { Form, Link, useActionData, useNavigation } from "react-router";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { describedBy } from "../../../components/ui/describedBy";
import { Field } from "../../../components/ui/Field";
import { TextInput } from "../../../components/ui/TextInput";
import { isFailure } from "../../../lib/forms";
import { lastEmail } from "../../../lib/session";
import type { forgotPasswordAction } from "../routes";
import "./ForgotPasswordPage.css";

export function ForgotPasswordPage() {
  const result = useActionData<typeof forgotPasswordAction>();
  const navigation = useNavigation();
  const busy = navigation.state === "submitting";
  const errors = isFailure(result) ? result.fieldErrors : {};
  const hint = "We will send a link to set a new password.";

  return (
    <section className="forgot-password-page">
      <h1>Forgot password</h1>
      {result?.ok ? (
        <Alert tone="success" title="Check your email">
          {result.message} If nothing arrives, ask the owner to set a new password for you.
        </Alert>
      ) : (
        <>
          <p className="forgot-password-page__lead">Enter the email you sign in with.</p>
          {isFailure(result) && Object.keys(errors).length === 0 && <Alert tone="danger" title={result.message} />}
          <Form method="post" className="forgot-password-page__form" noValidate>
            <Field label="Email" htmlFor="email" hint={hint} error={errors.email}>
              <TextInput
                id="email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="username"
                defaultValue={lastEmail()}
                autoFocus
                required
                invalid={Boolean(errors.email)}
                aria-describedby={describedBy("email", errors.email, hint)}
              />
            </Field>
            <Button type="submit" size="lg" block icon={Send} loading={busy}>
              Send reset link
            </Button>
          </Form>
        </>
      )}
      <Link to="/login" className="forgot-password-page__back" viewTransition>
        <ArrowLeft aria-hidden="true" size={18} /> Back to sign in
      </Link>
    </section>
  );
}
