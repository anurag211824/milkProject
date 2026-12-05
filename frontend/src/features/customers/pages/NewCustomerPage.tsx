import { ArrowLeft, UserPlus } from "lucide-react";
import { Form, useActionData, useNavigation } from "react-router";
import { Alert } from "../../../components/ui/Alert";
import { Button, ButtonLink } from "../../../components/ui/Button";
import { describedBy } from "../../../components/ui/describedBy";
import { Field } from "../../../components/ui/Field";
import { PageHeader } from "../../../components/ui/PageHeader";
import { TextArea } from "../../../components/ui/TextArea";
import { TextInput } from "../../../components/ui/TextInput";
import { isFailure } from "../../../lib/forms";
import { PlanFields } from "../components/PlanFields";
import { planErrors } from "../planForm";
import type { newCustomerAction } from "../routes";
import "./NewCustomerPage.css";

const PHONE_HINT = "10-digit mobile number. Bills and reminders go here.";

/** One screen: who they are, then their milk plan. Sensible values are filled in already. */
export function NewCustomerPage() {
  const result = useActionData<typeof newCustomerAction>();
  const navigation = useNavigation();
  const errors = isFailure(result) ? result.fieldErrors : {};
  const busy = navigation.state === "submitting";

  return (
    <div className="new-customer-page">
      <ButtonLink to="/customers" variant="ghost" icon={ArrowLeft} className="new-customer-page__back">
        Customers
      </ButtonLink>
      <PageHeader title="Add customer" description="Fill in who they are and how much milk they take." />
      {isFailure(result) && <Alert tone="danger" title={result.message} />}
      <Form method="post" className="new-customer-page__form" noValidate>
        <section className="new-customer-page__panel" aria-labelledby="new-customer-who">
          <h2 id="new-customer-who">1. Who is the customer?</h2>
          <Field label="Name" htmlFor="name" error={errors.name}>
            <TextInput id="name" name="name" autoComplete="off" autoFocus invalid={Boolean(errors.name)} aria-describedby={describedBy("name", errors.name)} />
          </Field>
          <Field label="WhatsApp number" htmlFor="whatsapp_no" hint={PHONE_HINT} error={errors.whatsapp_no}>
            <TextInput
              id="whatsapp_no"
              name="whatsapp_no"
              type="tel"
              inputMode="tel"
              autoComplete="off"
              className="num"
              invalid={Boolean(errors.whatsapp_no)}
              aria-describedby={describedBy("whatsapp_no", errors.whatsapp_no, PHONE_HINT)}
            />
          </Field>
          <Field label="Address" htmlFor="address" error={errors.address}>
            <TextArea id="address" name="address" rows={2} invalid={Boolean(errors.address)} aria-describedby={describedBy("address", errors.address)} />
          </Field>
        </section>
        <section className="new-customer-page__panel" aria-labelledby="new-customer-plan">
          <h2 id="new-customer-plan">2. Their milk plan</h2>
          <PlanFields errors={planErrors(errors)} />
        </section>
        <div className="new-customer-page__actions">
          <Button type="submit" size="lg" icon={UserPlus} loading={busy}>
            Save customer
          </Button>
        </div>
      </Form>
    </div>
  );
}
