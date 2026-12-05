import { createCowSchema } from "@milk/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Save } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { Field } from "../../../components/ui/Field";
import { TextInput } from "../../../components/ui/TextInput";
import { toApiError } from "../../../lib/apiError";
import { todayIso } from "../../../lib/format";
import { numberValue, textValue, validate } from "../../../lib/forms";
import { createCow, cowKeys } from "../api/cows.api";
import "./CowDialogs.css";

const BREEDS = ["Gir", "Sahiwal", "Red Sindhi", "Tharparkar", "HF Cross", "Jersey", "Desi", "Murrah (buffalo)"];

/** Name, breed, birth and purchase in one short form. */
export function AddCowDialog({ onDone }: { onDone: (message: string) => void }) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const save = useMutation({
    mutationFn: createCow,
    onSuccess: async (cow) => {
      await queryClient.invalidateQueries({ queryKey: cowKeys.all });
      onDone(`${cow.name} added to the herd`);
      void navigate(`/cows/${cow.id}`, { viewTransition: true });
    },
    onError: (error) => setErrors({ ...toApiError(error).fieldErrors }),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const checked = validate(createCowSchema, {
      name: textValue(form, "name"), breed: textValue(form, "breed"), date_of_birth: textValue(form, "date_of_birth"),
      purchase_date: textValue(form, "purchase_date"), purchase_price: numberValue(form, "purchase_price"),
    });
    if (!("data" in checked)) return setErrors(checked.fieldErrors);
    setErrors({});
    save.mutate(checked.data);
  }

  const failure = save.isError && Object.keys(errors).length === 0 ? toApiError(save.error).message : null;
  return (
    <Dialog open title="Add a cow" onClose={() => onDone("")}>
      <form className="cow-dialog" onSubmit={submit} noValidate>
        {failure && <Alert tone="danger" title={failure} />}
        <Field label="Name" htmlFor="cow-name" error={errors.name}>
          <TextInput id="cow-name" name="name" autoFocus invalid={Boolean(errors.name)} />
        </Field>
        <Field label="Breed" htmlFor="cow-breed" error={errors.breed}>
          <TextInput id="cow-breed" name="breed" list="cow-breeds" invalid={Boolean(errors.breed)} />
          <datalist id="cow-breeds">{BREEDS.map((breed) => <option key={breed} value={breed} />)}</datalist>
        </Field>
        <div className="cow-dialog__row">
          <Field label="Born on" htmlFor="cow-born" error={errors.date_of_birth}>
            <TextInput id="cow-born" name="date_of_birth" type="date" max={todayIso()} invalid={Boolean(errors.date_of_birth)} />
          </Field>
          <Field label="Bought on" htmlFor="cow-bought" error={errors.purchase_date}>
            <TextInput id="cow-bought" name="purchase_date" type="date" max={todayIso()} defaultValue={todayIso()} invalid={Boolean(errors.purchase_date)} />
          </Field>
        </div>
        <Field label="Price paid (₹)" htmlFor="cow-price" error={errors.purchase_price}>
          <TextInput id="cow-price" name="purchase_price" type="number" inputMode="decimal" min="0" className="num" invalid={Boolean(errors.purchase_price)} />
        </Field>
        <div className="cow-dialog__actions">
          <Button variant="secondary" onClick={() => onDone("")}>Cancel</Button>
          <Button type="submit" icon={Save} loading={save.isPending}>Add cow</Button>
        </div>
      </form>
    </Dialog>
  );
}
