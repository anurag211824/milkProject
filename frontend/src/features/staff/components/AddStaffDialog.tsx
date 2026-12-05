import { createEmployeeSchema } from "@milk/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { UserPlus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Dialog } from "../../../components/ui/Dialog";
import { toApiError } from "../../../lib/apiError";
import { numberValue, textValue, validate } from "../../../lib/forms";
import { createEmployee } from "../api/staff.api";
import { staffKeys } from "../api/staff.queries";
import { StaffFields } from "./StaffFields";
import "./StaffDialogs.css";

/** Name, mobile, job, salary and joining date. Sign-in is set up later under Staff logins. */
export function AddStaffDialog({ isOwner, onDone }: { isOwner: boolean; onDone: (message: string) => void }) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const save = useMutation({
    mutationFn: createEmployee,
    onSuccess: async (person) => {
      await queryClient.invalidateQueries({ queryKey: staffKeys.all });
      onDone(`${person.name} added`);
      void navigate(`/staff/${person.id}`, { viewTransition: true });
    },
    onError: (error) => setErrors({ ...toApiError(error).fieldErrors }),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const checked = validate(createEmployeeSchema, {
      name: textValue(form, "name"), phone: textValue(form, "phone"), email: textValue(form, "email"), role: textValue(form, "role"),
      joining_date: textValue(form, "joining_date"), monthly_salary: numberValue(form, "monthly_salary"),
    });
    if (!("data" in checked)) return setErrors(checked.fieldErrors);
    setErrors({});
    save.mutate(checked.data);
  }

  const failure = save.isError && Object.keys(errors).length === 0 ? toApiError(save.error).message : null;
  return (
    <Dialog open title="Add staff" onClose={() => onDone("")}>
      <form className="staff-dialog" onSubmit={submit} noValidate>
        {failure && <Alert tone="danger" title={failure} />}
        <StaffFields errors={errors} isOwner={isOwner} />
        <div className="staff-dialog__actions">
          <Button variant="secondary" onClick={() => onDone("")}>Cancel</Button>
          <Button type="submit" icon={UserPlus} loading={save.isPending}>Add staff</Button>
        </div>
      </form>
    </Dialog>
  );
}
