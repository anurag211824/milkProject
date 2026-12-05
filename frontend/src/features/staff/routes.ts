import { idSchema } from "@milk/shared";
import { data, type LoaderFunctionArgs } from "react-router";
import { can, requireAuth, requirePermission } from "../../app/guards";
import { pageParam } from "../../lib/pageParam";
import { queryClient } from "../../lib/queryClient";
import {
  attendanceQuery, employeeDeliveriesQuery, employeePaymentsQuery, employeeQuery, employeesQuery, staffListParams, staffTabFrom,
} from "./api/staff.queries";

/** /staff: everyone who works here, with this month's attendance. */
export async function staffLoader({ request }: LoaderFunctionArgs) {
  const session = await requirePermission(request, "employees:read", "employees:read-basic");
  const params = staffListParams(new URL(request.url).searchParams);
  await queryClient.ensureQueryData(employeesQuery(params.group, params.search, params.page));
  return { canWrite: can(session, "employees:write"), isOwner: session.user.role === "owner" };
}

/** /staff/:id: anyone may open their own profile; the server decides what others may see. */
export async function staffProfileLoader({ request, params }: LoaderFunctionArgs) {
  const session = await requireAuth(request);
  const id = idSchema.safeParse(params.id);
  if (!id.success) throw data("Not found", { status: 404 });
  const own = id.data === session.user.id;
  const access = {
    canSeeAttendance: own || can(session, "attendance:read"),
    canSeePay: own || can(session, "employee-payments:read"),
    canSeeDeliveries: can(session, "deliveries:read", "deliveries:write") || (own && can(session, "deliveries:own")),
    canWrite: can(session, "employees:write"),
    own,
    canList: can(session, "employees:read", "employees:read-basic"),
    isOwner: session.user.role === "owner",
  };
  const searchParams = new URL(request.url).searchParams;
  const tab = staffTabFrom(searchParams);
  const page = pageParam(searchParams);
  const loads: Promise<unknown>[] = [queryClient.ensureQueryData(employeeQuery(id.data))];
  if (tab === "attendance" && access.canSeeAttendance) loads.push(queryClient.ensureQueryData(attendanceQuery(id.data)));
  if (tab === "pay" && access.canSeePay) loads.push(queryClient.ensureQueryData(employeePaymentsQuery(id.data, page)));
  if (tab === "deliveries" && access.canSeeDeliveries) loads.push(queryClient.ensureQueryData(employeeDeliveriesQuery(id.data, page)));
  await Promise.all(loads);
  return { id: id.data, tab, page, ...access };
}
