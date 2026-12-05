import { LogIn } from "lucide-react";
import { Form, Link, useActionData, useNavigation, useSearchParams } from "react-router";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { describedBy } from "../../../components/ui/describedBy";
import { Field } from "../../../components/ui/Field";
import { PasswordInput } from "../../../components/ui/PasswordInput";
import { TextInput } from "../../../components/ui/TextInput";
import { isFailure } from "../../../lib/forms";
import { lastEmail } from "../../../lib/session";
import type { loginAction } from "../routes";
import "./LoginPage.css";

export function LoginPage() {
  const result = useActionData<typeof loginAction>();
  const navigation = useNavigation();
  const [params] = useSearchParams();
  const busy = navigation.state !== "idle" && navigation.formMethod === "POST";
  const errors = isFailure(result) ? result.fieldErrors : {};
  const remembered = lastEmail();

  return (
    <section className="login-page">
      <h1>Sign in</h1>
      <p className="login-page__lead">Use the email and password the owner gave you.</p>

      {params.get("expired") && <Alert tone="info" title="You were signed out. Please sign in again." />}
      {params.get("reset") && <Alert tone="success" title="Password changed. Sign in with your new password." />}
      {isFailure(result) && Object.keys(errors).length === 0 && <Alert tone="danger" title={result.message} />}

      <Form method="post" replace className="login-page__form" noValidate>
        <Field label="Email" htmlFor="email" error={errors.email}>
          <TextInput
            id="email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="username"
            defaultValue={remembered}
            autoFocus={!remembered}
            required
            invalid={Boolean(errors.email)}
            aria-describedby={describedBy("email", errors.email)}
          />
        </Field>
        <Field label="Password" htmlFor="password" error={errors.password}>
          <PasswordInput
            id="password"
            name="password"
            autoComplete="current-password"
            autoFocus={Boolean(remembered)}
            required
            invalid={Boolean(errors.password)}
            aria-describedby={describedBy("password", errors.password)}
          />
        </Field>
        <Button type="submit" size="lg" block icon={LogIn} loading={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </Button>
      </Form>

      <Link to="/forgot-password" className="login-page__link" viewTransition>
        Forgot your password?
      </Link>
    </section>
  );
}
