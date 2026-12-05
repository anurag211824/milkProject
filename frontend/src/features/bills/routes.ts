import { generateBillSchema, idSchema, type Bill } from "@milk/shared";
import { data, redirect, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { can, requirePermission } from "../../app/guards";
import { failureFrom, formValues, validate, type FormResult } from "../../lib/forms";
import { queryClient } from "../../lib/queryClient";
import { customerKeys } from "../customers/api/customers.queries";
import { generateBill } from "./api/bills.api";
import { billEntriesQuery, billKeys, billParamsFrom, billPaymentsQuery, billQuery, billsListQuery, billsSummaryQuery } from "./api/bills.queries";

export async function billsLoader({ request }: LoaderFunctionArgs) {
  const session = await requirePermission(request, "bills:read");
  await Promise.all([
    queryClient.query(billsListQuery(billParamsFrom(new URL(request.url).searchParams))),
    queryClient.query(billsSummaryQuery()),
  ]);
  return { canWrite: can(session, "bills:write") };
}

export async function newBillLoader({ request }: LoaderFunctionArgs) {
  await requirePermission(request, "bills:write");
  const customer = idSchema.safeParse(new URL(request.url).searchParams.get("customer"));
  return { customerId: customer.success ? customer.data : null };
}

/** Creates the bill after the preview was checked, then opens it. */
export async function newBillAction({ request }: ActionFunctionArgs): Promise<FormResult> {
  const form = await request.formData();
  const checked = validate(generateBillSchema, { ...formValues(form, ["start_date", "end_date"]), customer_id: Number(form.get("customer_id")) });
  if (!("data" in checked)) return checked;
  let bill: Bill;
  try {
    bill = await generateBill(checked.data);
  } catch (error) {
    return failureFrom(error);
  }
  await Promise.all([queryClient.invalidateQueries({ queryKey: billKeys.all }), queryClient.invalidateQueries({ queryKey: customerKeys.all })]);
  throw redirect(`/bills/${bill.id}?created=1`);
}

export async function billLoader({ request, params }: LoaderFunctionArgs) {
  const session = await requirePermission(request, "bills:read");
  const id = idSchema.safeParse(params.id);
  if (!id.success) throw data("Not found", { status: 404 });
  await Promise.all([
    queryClient.ensureQueryData(billQuery(id.data)),
    queryClient.ensureQueryData(billEntriesQuery(id.data)),
    queryClient.ensureQueryData(billPaymentsQuery(id.data)),
  ]);
  return {
    id: id.data,
    canPay: can(session, "payments:write"),
    canMessage: can(session, "messages:write"),
    canCancel: can(session, "bills:cancel"),
    canReverse: can(session, "payments:reverse"),
  };
}
