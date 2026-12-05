import { ROLE_LABELS, ROLES, type EmployeeProfile, type Role } from "@milk/shared";
import { Field } from "../../../components/ui/Field";
import { Select } from "../../../components/ui/Select";
import { TextInput } from "../../../components/ui/TextInput";
import { todayIso } from "../../../lib/format";

const SENIOR: readonly Role[] = ["owner", "manager"];

/** Roles the viewer may give: only the owner appoints owners and managers. */
function roleOptions(isOwner: boolean, current?: Role) {
  return ROLES.filter((role) => isOwner || !SENIOR.includes(role) || role === current).map((role) => ({ value: role, label: ROLE_LABELS[role] }));
}

/** The shared fields of the add and edit staff forms. */
export function StaffFields({ person, errors, isOwner, lockRole = false }: {
  person?: EmployeeProfile;
  errors: Record<string, string>;
  isOwner: boolean;
  lockRole?: boolean;
}) {
  return (
    <>
      <Field label="Name" htmlFor="staff-name" error={errors.name}>
        <TextInput id="staff-name" name="name" autoFocus autoComplete="off" defaultValue={person?.name} invalid={Boolean(errors.name)} />
      </Field>
      <div className="staff-dialog__row">
        <Field label="Mobile number" htmlFor="staff-phone" error={errors.phone}>
          <TextInput id="staff-phone" name="phone" type="tel" inputMode="numeric" maxLength={10} className="num" defaultValue={person?.phone} invalid={Boolean(errors.phone)} />
        </Field>
        <Field label="Job" htmlFor="staff-role" error={errors.role} hint={lockRole ? "You cannot change your own job" : undefined}>
          <Select
            id="staff-role"
            name="role"
            options={roleOptions(isOwner, person?.role)}
            defaultValue={person?.role ?? "helper"}
            disabled={lockRole}
            invalid={Boolean(errors.role)}
          />
        </Field>
      </div>
      <div className="staff-dialog__row">
        <Field label="Monthly salary (₹)" htmlFor="staff-salary" error={errors.monthly_salary}>
          <TextInput id="staff-salary" name="monthly_salary" type="number" inputMode="decimal" min="0" className="num" defaultValue={person?.monthly_salary} invalid={Boolean(errors.monthly_salary)} />
        </Field>
        <Field label="Joined on" htmlFor="staff-joined" error={errors.joining_date}>
          <TextInput id="staff-joined" name="joining_date" type="date" max={todayIso()} defaultValue={person?.joining_date ?? todayIso()} invalid={Boolean(errors.joining_date)} />
        </Field>
      </div>
      <Field label="Email" htmlFor="staff-email" optional hint="Only needed if they will sign in" error={errors.email}>
        <TextInput id="staff-email" name="email" type="email" autoComplete="off" defaultValue={person?.email ?? undefined} invalid={Boolean(errors.email)} />
      </Field>
    </>
  );
}
