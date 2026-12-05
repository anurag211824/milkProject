import type { EmployeeProfile } from "@milk/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { LogOut, UserCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { Field } from "../../../components/ui/Field";
import { TextInput } from "../../../components/ui/TextInput";
import { toApiError } from "../../../lib/apiError";
import { todayIso } from "../../../lib/format";
import { setEmployeeStatus } from "../api/staff.api";
import { staffKeys } from "../api/staff.queries";
import "./StaffDialogs.css";

/** Mark someone as left (keeps every record and signs them out) or bring them back. */
export function StaffStatusDialog({ person, onDone }: { person: EmployeeProfile; onDone: (message: string) => void }) {
  const leaving = person.is_active;
  const [leavingDate, setLeavingDate] = useState(todayIso());
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: () => setEmployeeStatus(person.id, leaving ? { is_active: false, leaving_date: leavingDate } : { is_active: true }),
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: staffKeys.all });
      onDone(saved.is_active ? `${saved.name} is back at work` : `${saved.name} marked as left`);
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    save.mutate();
  }

  const error = save.isError ? toApiError(save.error) : null;
  return (
    <Dialog open title={leaving ? `${person.name} has left?` : `${person.name} is back?`} onClose={() => onDone("")}>
      <form className="staff-dialog" onSubmit={submit} noValidate>
        {error && !error.fieldErrors.leaving_date && <Alert tone="danger" title={error.message} />}
        {leaving ? (
          <>
            <Field label="Last working day" htmlFor="staff-leaving" error={error?.fieldErrors.leaving_date}>
              <TextInput id="staff-leaving" type="date" value={leavingDate} min={person.joining_date} onChange={(event) => setLeavingDate(event.target.value)} />
            </Field>
            <p className="staff-dialog__note">Their attendance and pay stay on record. If they could sign in, they are signed out now.</p>
          </>
        ) : (
          <p className="staff-dialog__note">They will show in the attendance sheet again from today. Sign-in stays off until you turn it on in Staff logins.</p>
        )}
        <div className="staff-dialog__actions">
          <Button variant="secondary" onClick={() => onDone("")}>Cancel</Button>
          <Button type="submit" variant={leaving ? "danger" : "primary"} icon={leaving ? LogOut : UserCheck} loading={save.isPending}>
            {leaving ? "Mark as left" : "Mark as working"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
