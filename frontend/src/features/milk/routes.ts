import { createMilkRecordSchema, idSchema, updateMilkRecordSchema, type MilkRecord } from "@milk/shared";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { z } from "zod";
import { can, requirePermission } from "../../app/guards";
import { failureFrom, type FormResult } from "../../lib/forms";
import { queryClient } from "../../lib/queryClient";
import { cowKeys } from "../cows/api/cows.api";
import { stockKeys } from "../daily-stock/api/stock.api";
import { dashboardKeys } from "../home/api/dashboard.api";
import { deleteMilk, milkDayQuery, milkKeys, milkParamsFrom, milkSheetQuery, saveMilk, updateMilk } from "./api/milk.api";

export async function milkLoader({ request }: LoaderFunctionArgs) {
  const session = await requirePermission(request, "milk-records:read", "milk-records:write", "milk-records:own");
  const params = milkParamsFrom(new URL(request.url).searchParams);
  const seesTotals = can(session, "milk-records:read");
  await Promise.all([
    queryClient.ensureQueryData(milkSheetQuery(params.date, params.session)),
    seesTotals ? queryClient.ensureQueryData(milkDayQuery(params.date)) : Promise.resolve(null),
  ]);
  return {
    ...params,
    seesTotals,
    canWrite: can(session, "milk-records:write", "milk-records:own"),
    canFixAny: can(session, "milk-records:write"),
    userId: session.user.id,
  };
}

const intent = z.discriminatedUnion("intent", [
  z.object({ intent: z.literal("save"), records: z.array(createMilkRecordSchema).min(1) }),
  z.object({ intent: z.literal("update"), id: idSchema, changes: updateMilkRecordSchema }),
  z.object({ intent: z.literal("delete"), id: idSchema }),
]);

export async function milkAction({ request }: ActionFunctionArgs): Promise<FormResult<MilkRecord[]>> {
  const body: unknown = await request.json();
  const parsed = intent.safeParse(body);
  if (!parsed.success) return { ok: false, message: "Something in the list is not valid. Reload the page.", fieldErrors: {} };
  try {
    let result: FormResult<MilkRecord[]>;
    if (parsed.data.intent === "save") {
      const saved = await saveMilk(parsed.data.records);
      result = { ok: true, message: `Milk saved for ${saved.length} cow${saved.length === 1 ? "" : "s"}`, data: saved };
    } else if (parsed.data.intent === "update") {
      const saved = await updateMilk(parsed.data.id, parsed.data.changes);
      result = { ok: true, message: `Updated ${saved.cow_name}`, data: [saved] };
    } else {
      await deleteMilk(parsed.data.id);
      result = { ok: true, message: "Record removed", data: [] };
    }
    // Milk stock and the home screen are worked out from these records on the server.
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: milkKeys.all }),
      queryClient.invalidateQueries({ queryKey: cowKeys.all }),
      queryClient.invalidateQueries({ queryKey: stockKeys.all }),
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
    ]);
    return result;
  } catch (error) {
    return failureFrom(error);
  }
}
