import { idSchema, userAccessSchema, type SystemUser } from "@milk/shared";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { requirePermission } from "../../app/guards";
import { failureFrom, formValues, validate, type FormResult } from "../../lib/forms";
import { queryClient } from "../../lib/queryClient";
import { updateUserAccess } from "./api/users.api";
import { usersKeys, usersListQuery, usersParamsFrom } from "./api/users.queries";

export async function usersLoader({ request }: LoaderFunctionArgs) {
  await requirePermission(request, "users:manage");
  const params = usersParamsFrom(new URL(request.url).searchParams);
  await queryClient.ensureQueryData(usersListQuery(params));
  return null;
}

/** Gives (intent=enable) or removes (intent=disable) a staff member's login. */
export async function usersAction({ request }: ActionFunctionArgs): Promise<FormResult<SystemUser>> {
  const form = await request.formData();
  const id = idSchema.safeParse(form.get("id"));
  if (!id.success) return { ok: false, message: "This staff member could not be found. Reload the page.", fieldErrors: {} };
  const values = formValues(form, ["email", "password"]);
  const checked = validate(userAccessSchema, {
    enabled: form.get("intent") === "enable",
    email: values.email,
    password: values.password,
  });
  if (!("data" in checked)) return checked;
  try {
    const user = await updateUserAccess(id.data, checked.data);
    await queryClient.invalidateQueries({ queryKey: usersKeys.all });
    const message = checked.data.enabled ? `${user.name} can now sign in` : `${user.name} can no longer sign in`;
    return { ok: true, message, data: user };
  } catch (error) {
    return failureFrom(error);
  }
}
