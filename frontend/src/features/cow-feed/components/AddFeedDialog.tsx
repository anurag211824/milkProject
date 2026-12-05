import { createFeedRecordSchema } from "@milk/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Save } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { Field } from "../../../components/ui/Field";
import { TextInput } from "../../../components/ui/TextInput";
import { toApiError } from "../../../lib/apiError";
import { todayIso } from "../../../lib/format";
import { numberValue, textValue, validate } from "../../../lib/forms";
import { cowKeys } from "../../cows/api/cows.api";
import { CowSelect } from "../../cows/components/CowSelect";
import { createFeed, feedKeys } from "../api/feed.api";
import "./AddFeedDialog.css";

const FEED_TYPES = ["Green fodder", "Dry fodder (bhusa)", "Cattle concentrate", "Oil cake (khal)", "Mineral mixture", "Silage"];

/** Feed for the whole herd (most common) or one cow. */
export function AddFeedDialog({ onDone }: { onDone: (message: string) => void }) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: createFeed,
    onSuccess: async (record) => {
      await Promise.all([queryClient.invalidateQueries({ queryKey: feedKeys.all }), queryClient.invalidateQueries({ queryKey: cowKeys.all })]);
      onDone(`${record.feed_type} saved`);
    },
    onError: (error) => setErrors({ ...toApiError(error).fieldErrors }),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const checked = validate(createFeedRecordSchema, {
      cow_id: numberValue(form, "cow_id"), feed_date: textValue(form, "feed_date"), feed_type: textValue(form, "feed_type"),
      quantity_kg: numberValue(form, "quantity_kg"), cost: numberValue(form, "cost"),
    });
    if (!("data" in checked)) return setErrors(checked.fieldErrors);
    setErrors({});
    save.mutate(checked.data);
  }

  const failure = save.isError && Object.keys(errors).length === 0 ? toApiError(save.error).message : null;
  return (
    <Dialog open title="Add feed" onClose={() => onDone("")}>
      <form className="add-feed" onSubmit={submit} noValidate>
        {failure && <Alert tone="danger" title={failure} />}
        <Field label="For" htmlFor="feed-cow" error={errors.cow_id}>
          <CowSelect id="feed-cow" name="cow_id" herdLabel="Whole herd" defaultValue="" />
        </Field>
        <Field label="Feed" htmlFor="feed-type" error={errors.feed_type}>
          <TextInput id="feed-type" name="feed_type" list="feed-types" autoFocus invalid={Boolean(errors.feed_type)} />
          <datalist id="feed-types">{FEED_TYPES.map((type) => <option key={type} value={type} />)}</datalist>
        </Field>
        <div className="add-feed__row">
          <Field label="Quantity (kg)" htmlFor="feed-kg" error={errors.quantity_kg}>
            <TextInput id="feed-kg" name="quantity_kg" type="number" inputMode="decimal" min="0" step="0.5" className="num" invalid={Boolean(errors.quantity_kg)} />
          </Field>
          <Field label="Cost (₹)" htmlFor="feed-cost" optional error={errors.cost}>
            <TextInput id="feed-cost" name="cost" type="number" inputMode="decimal" min="0" className="num" />
          </Field>
        </div>
        <Field label="Date" htmlFor="feed-date" error={errors.feed_date}>
          <TextInput id="feed-date" name="feed_date" type="date" defaultValue={todayIso()} max={todayIso()} />
        </Field>
        <p className="add-feed__note">Record the money paid for feed in Expenses too; this list tracks what the cows ate.</p>
        <div className="add-feed__actions">
          <Button variant="secondary" onClick={() => onDone("")}>Cancel</Button>
          <Button type="submit" icon={Save} loading={save.isPending}>Save feed</Button>
        </div>
      </form>
    </Dialog>
  );
}
