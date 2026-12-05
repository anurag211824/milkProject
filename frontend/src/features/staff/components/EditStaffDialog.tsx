import { updateEmployeeSchema, type EmployeeProfile } from "@milk/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Save } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { toApiError } from "../../../lib/apiError";
import { numberValue, textValue, validate } from "../../../lib/forms";
import { updateEmployee } from "../api/staff.api";
import { staffKeys } from "../api/staff.queries";
import { StaffFields } from "./StaffFields";
import "./StaffDialogs.css";

/** Same form as Add, filled in. Only changed fields are sent. */
export function EditStaffDialog({ person, isOwner, own, onDone }: {
  person: EmployeeProfile;
  isOwner: boolean;
  own: boolean;
  onDone: (message: string) => void;
}) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: (input: Parameters<typeof updateEmployee>[1]) => updateEmployee(person.id, input),
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: staffKeys.all });
      onDone(`${saved.name} updated`);
    },
    onError: (error) => setErrors({ ...toApiError(error).fieldErrors }),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = textValue(form, "email") ?? null;
    const values = {
      name: textValue(form, "name"), phone: textValue(form, "phone"), email, role: own ? undefined : textValue(form, "role"),
      joining_date: textValue(form, "joining_date"), monthly_salary: numberValue(form, "monthly_salary"),
    };
    const changed = {
      name: values.name !== person.name ? values.name : undefined,
      phone: values.phone !== person.phone ? values.phone : undefined,
      email: values.email !== (person.email ?? null) ? values.email : undefined,
      role: values.role !== person.role ? values.role : undefined,
      joining_date: values.joining_date !== person.joining_date ? values.joining_date : undefined,
      monthly_salary: values.monthly_salary !== person.monthly_salary ? values.monthly_salary : undefined,
    };
    if (Object.values(changed).every((value) => value === undefined)) return onDone("");
    const checked = validate(updateEmployeeSchema, changed);
    if (!("data" in checked)) return setErrors(checked.fieldErrors);
    setErrors({});
    save.mutate(checked.data);
  }

  const failure = save.isError && Object.keys(errors).length === 0 ? toApiError(save.error).message : null;
  return (
    <Dialog open title={`Edit ${person.name}`} onClose={() => onDone("")}>
      <form className="staff-dialog" onSubmit={submit} noValidate>
        {failure && <Alert tone="danger" title={failure} />}
        <StaffFields person={person} errors={errors} isOwner={isOwner} lockRole={own} />
        <div className="staff-dialog__actions">
          <Button variant="secondary" onClick={() => onDone("")}>Cancel</Button>
          <Button type="submit" icon={Save} loading={save.isPending}>Save changes</Button>
        </div>
      </form>
    </Dialog>
  );
}
