import type { LoaderFunctionArgs } from "react-router";
import { requirePermission } from "../../app/guards";
import { queryClient } from "../../lib/queryClient";
import { activityFiltersQuery, activityParams, activityQuery } from "./api/activity.api";

/** /activity: the owner's record of every change, correction and deletion. */
export async function activityLoader({ request }: LoaderFunctionArgs) {
  await requirePermission(request, "audit-logs:read");
  const params = activityParams(new URL(request.url).searchParams);
  await Promise.all([queryClient.ensureQueryData(activityQuery(params)), queryClient.ensureQueryData(activityFiltersQuery())]);
  return null;
}
