import { changePasswordSchema, forgotPasswordSchema, loginSchema, resetPasswordSchema } from "@milk/shared";
import { redirect, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { hasSession, requireAuth, safeNext } from "../../app/guards";
import { failureFrom, formValues, validate, type FormResult } from "../../lib/forms";
import { queryClient } from "../../lib/queryClient";
import { endSession, rememberEmail, setAccessToken } from "../../lib/session";
import { changePassword, forgotPassword, login, logout, resetPassword } from "./api/auth.api";
import { attendanceQuery } from "../staff/api/staff.queries";
import { meQuery } from "./api/auth.queries";

export async function loginLoader(): Promise<null> {
  if (await hasSession()) throw redirect("/");
  return null;
}

export async function loginAction({ request }: ActionFunctionArgs): Promise<FormResult> {
  const checked = validate(loginSchema, formValues(await request.formData(), ["email", "password"]));
  if (!("data" in checked)) return checked;
  try {
    const result = await login(checked.data);
    queryClient.clear();
    setAccessToken(result.accessToken);
    queryClient.setQueryData(meQuery.queryKey, result.user);
    rememberEmail(checked.data.email);
  } catch (error) {
    return failureFrom(error);
  }
  throw redirect(safeNext(new URL(request.url).searchParams.get("next")));
}

export async function logoutAction(): Promise<Response> {
  await logout();
  endSession();
  queryClient.clear();
  return redirect("/login");
}

export async function forgotPasswordAction({ request }: ActionFunctionArgs): Promise<FormResult> {
  const checked = validate(forgotPasswordSchema, formValues(await request.formData(), ["email"]));
  if (!("data" in checked)) return checked;
  try {
    await forgotPassword(checked.data);
  } catch (error) {
    return failureFrom(error);
  }
  return { ok: true, message: "If this email has an account, a reset link is on its way. The link works for 30 minutes.", data: null };
}

function passwordsMatch(form: FormData, field: string): FormResult | null {
  if (form.get(field) === form.get("confirmPassword")) return null;
  return { ok: false, message: "Please correct the highlighted fields", fieldErrors: { confirmPassword: "The two passwords do not match" } };
}

export async function resetPasswordAction({ request }: ActionFunctionArgs): Promise<FormResult> {
  const form = await request.formData();
  const mismatch = passwordsMatch(form, "newPassword");
  if (mismatch) return mismatch;
  const checked = validate(resetPasswordSchema, formValues(form, ["token", "newPassword"]));
  if (!("data" in checked)) return checked;
  try {
    await resetPassword(checked.data);
  } catch (error) {
    return failureFrom(error);
  }
  throw redirect("/login?reset=1");
}

export async function profileLoader({ request }: LoaderFunctionArgs) {
  const session = await requireAuth(request);
  await queryClient.ensureQueryData(attendanceQuery(session.user.id));
  return session;
}

export async function profileAction({ request }: ActionFunctionArgs): Promise<FormResult> {
  const form = await request.formData();
  const mismatch = passwordsMatch(form, "newPassword");
  if (mismatch) return mismatch;
  const checked = validate(changePasswordSchema, formValues(form, ["currentPassword", "newPassword"]));
  if (!("data" in checked)) return checked;
  try {
    await changePassword(checked.data);
  } catch (error) {
    return failureFrom(error);
  }
  return { ok: true, message: "Password changed. Other phones and computers were signed out.", data: null };
}
