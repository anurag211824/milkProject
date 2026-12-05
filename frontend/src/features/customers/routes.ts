import {
  createCustomerSchema, createPlanSchema, dateSchema, idSchema, updateCustomerSchema, type Customer, type Plan,
} from "@milk/shared";
import { data, redirect, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { can, requirePermission } from "../../app/guards";
import { failureFrom, formValues, textValue, validate, type FormResult } from "../../lib/forms";
import { queryClient } from "../../lib/queryClient";
import * as api from "./api/customers.api";
import {
  customerBillsQuery, customerCalendarQuery, customerEntriesQuery, customerKeys, customerLedgerQuery,
  customerParamsFrom, customerPaymentsQuery, customerPlansQuery, customerQuery, customersListQuery, customerTabFrom,
} from "./api/customers.queries";
import { planFromForm } from "./planForm";

export async function customersLoader({ request }: LoaderFunctionArgs) {
  const session = await requirePermission(request, "customers:read");
  await queryClient.ensureQueryData(customersListQuery(customerParamsFrom(new URL(request.url).searchParams)));
  return { canWrite: can(session, "customers:write") };
}

export async function newCustomerLoader({ request }: LoaderFunctionArgs) {
  await requirePermission(request, "customers:write");
  return null;
}

export async function newCustomerAction({ request }: ActionFunctionArgs): Promise<FormResult> {
  const form = await request.formData();
  const checked = validate(createCustomerSchema, { ...formValues(form, ["name", "whatsapp_no", "address"]), plan: planFromForm(form) });
  if (!("data" in checked)) return checked;
  let created: Customer;
  try {
    created = await api.createCustomer(checked.data);
  } catch (error) {
    return failureFrom(error);
  }
  await queryClient.invalidateQueries({ queryKey: customerKeys.all });
  throw redirect(`/customers/${created.id}?added=1`);
}

/** Loads the profile plus whatever the open tab shows, so the page renders without spinners. */
export async function customerLoader({ request, params }: LoaderFunctionArgs) {
  const session = await requirePermission(request, "customers:read");
  const id = idSchema.safeParse(params.id);
  if (!id.success) throw data("Not found", { status: 404 });
  const { tab, page } = customerTabFrom(new URL(request.url).searchParams);
  const access = {
    canWrite: can(session, "customers:write"),
    canEntries: can(session, "daily-entries:read"),
    canBills: can(session, "bills:read"),
    canPayments: can(session, "payments:read"),
    canMakeBill: can(session, "bills:write"),
    canTakePayment: can(session, "payments:write"),
  };
  const loads: Promise<unknown>[] = [
    queryClient.ensureQueryData(customerQuery(id.data)),
    queryClient.ensureQueryData(customerCalendarQuery(id.data)),
  ];
  if (tab === "plans") loads.push(queryClient.ensureQueryData(customerPlansQuery(id.data)));
  if (tab === "entries" && access.canEntries) loads.push(queryClient.ensureQueryData(customerEntriesQuery(id.data, page)));
  if (tab === "bills" && access.canBills) loads.push(queryClient.ensureQueryData(customerBillsQuery(id.data, page)));
  if (tab === "payments" && access.canPayments) loads.push(queryClient.ensureQueryData(customerPaymentsQuery(id.data, page)));
  if (tab === "ledger" && access.canBills) loads.push(queryClient.ensureQueryData(customerLedgerQuery(id.data)));
  await Promise.all(loads);
  return { id: id.data, tab, page, ...access };
}

/** One action for the profile's dialogs: edit details, (de)activate, change plan, end plan. */
export async function customerAction({ request, params }: ActionFunctionArgs): Promise<FormResult<Customer | Plan>> {
  const id = idSchema.parse(params.id);
  const form = await request.formData();
  const intent = form.get("intent");
  try {
    let result: FormResult<Customer | Plan>;
    if (intent === "update") {
      const checked = validate(updateCustomerSchema, formValues(form, ["name", "whatsapp_no", "address"]));
      if (!("data" in checked)) return checked;
      result = { ok: true, message: "Details saved", data: await api.updateCustomer(id, checked.data) };
    } else if (intent === "status") {
      const active = form.get("is_active") === "true";
      result = { ok: true, message: active ? "Customer is active again" : "Customer marked inactive", data: await api.setCustomerStatus(id, active) };
    } else if (intent === "change-plan") {
      const checked = validate(createPlanSchema, { ...planFromForm(form), customer_id: id, close_previous: form.get("close_previous") === "true" });
      if (!("data" in checked)) return checked;
      result = { ok: true, message: "New plan saved", data: await api.createPlan(checked.data) };
    } else if (intent === "close-plan") {
      const planId = idSchema.parse(form.get("plan_id"));
      const end = dateSchema.safeParse(textValue(form, "end_date"));
      if (!end.success) return { ok: false, message: "Pick the last day", fieldErrors: { end_date: "Pick the last day" } };
      result = { ok: true, message: "Plan ended", data: await api.closePlan(planId, end.data) };
    } else {
      return { ok: false, message: "Unknown action", fieldErrors: {} };
    }
    await queryClient.invalidateQueries({ queryKey: customerKeys.all });
    return result;
  } catch (error) {
    return failureFrom(error);
  }
}
