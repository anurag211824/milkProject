import type { LoaderFunctionArgs } from "react-router";
import { can, requirePermission } from "../../app/guards";
import { queryClient } from "../../lib/queryClient";
import { employeesByRoleQuery } from "../staff/api/staff.queries";
import { dayListQuery, deliveryParamsFrom, deliverySummaryQuery } from "./api/deliveries.queries";

export async function deliveriesLoader({ request }: LoaderFunctionArgs) {
  const session = await requirePermission(request, "deliveries:read", "deliveries:write", "deliveries:own");
  const params = deliveryParamsFrom(new URL(request.url).searchParams);
  const isDeliveryBoy = session.user.role === "delivery_boy";
  const canPickups = can(session, "deliveries:read", "deliveries:write");
  const tab = canPickups ? params.tab : "home";
  // Supervisors and managers pick who delivered; delivery boys are always themselves.
  const choosesDeliverer = !isDeliveryBoy && can(session, "deliveries:write");
  await Promise.all([
    queryClient.ensureQueryData(dayListQuery(tab, params.date, params.session)),
    queryClient.ensureQueryData(deliverySummaryQuery(params.date)),
    choosesDeliverer ? queryClient.ensureQueryData(employeesByRoleQuery("delivery_boy")) : Promise.resolve(null),
  ]);
  return {
    ...params,
    tab,
    canPickups,
    canComplete: can(session, "deliveries:write", "deliveries:own"),
    canConfirmPickup: can(session, "deliveries:write"),
    choosesDeliverer,
    canPickDate: canPickups,
  };
}
