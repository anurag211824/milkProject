import type { Customer } from "@milk/shared";
import { Save } from "lucide-react";
import { useFetcher } from "react-router";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { Field } from "../../../components/ui/Field";
import { TextArea } from "../../../components/ui/TextArea";
import { TextInput } from "../../../components/ui/TextInput";
import { isFailure } from "../../../lib/forms";
import { useFetcherDone } from "../../../lib/useFetcherDone";
import type { customerAction } from "../routes";
import "./CustomerDialogs.css";

export function EditCustomerDialog({ customer, onDone }: { customer: Customer; onDone: (message: string) => void }) {
  const fetcher = useFetcher<typeof customerAction>();
  const errors = isFailure(fetcher.data) ? fetcher.data.fieldErrors : {};
  useFetcherDone(fetcher.state, fetcher.data, onDone);

  return (
    <Dialog open title="Edit details" onClose={() => onDone("")}>
      <fetcher.Form method="post" className="customer-dialog__form" noValidate>
        <input type="hidden" name="intent" value="update" />
        {isFailure(fetcher.data) && Object.keys(errors).length === 0 && <Alert tone="danger" title={fetcher.data.message} />}
        <Field label="Name" htmlFor="edit-name" error={errors.name}>
          <TextInput id="edit-name" name="name" defaultValue={customer.name} invalid={Boolean(errors.name)} />
        </Field>
        <Field label="WhatsApp number" htmlFor="edit-whatsapp" error={errors.whatsapp_no}>
          <TextInput id="edit-whatsapp" name="whatsapp_no" type="tel" inputMode="tel" defaultValue={customer.whatsapp_no} className="num" invalid={Boolean(errors.whatsapp_no)} />
        </Field>
        <Field label="Address" htmlFor="edit-address" error={errors.address}>
          <TextArea id="edit-address" name="address" rows={2} defaultValue={customer.address} invalid={Boolean(errors.address)} />
        </Field>
        <div className="customer-dialog__actions">
          <Button variant="secondary" onClick={() => onDone("")}>Cancel</Button>
          <Button type="submit" icon={Save} loading={fetcher.state !== "idle"}>Save</Button>
        </div>
      </fetcher.Form>
    </Dialog>
  );
}
