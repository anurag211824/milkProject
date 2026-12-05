import { createEntrySchema, idSchema, updateEntrySchema, type Entry } from "@milk/shared";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { z } from "zod";
import { can, requirePermission } from "../../app/guards";
import { failureFrom, type FormResult } from "../../lib/forms";
import { queryClient } from "../../lib/queryClient";
import { customerKeys } from "../customers/api/customers.queries";
import { stockKeys } from "../daily-stock/api/stock.api";
import { dashboardKeys } from "../home/api/dashboard.api";
import { addEntry, deleteEntry, saveEntries, updateEntry } from "./api/entries.api";
import { entryKeys, entrySummaryQuery, registerParamsFrom, registerQuery } from "./api/entries.queries";

export async function registerLoader({ request }: LoaderFunctionArgs) {
  const session = await requirePermission(request, "daily-entries:read", "daily-entries:write");
  const params = registerParamsFrom(new URL(request.url).searchParams);
  await Promise.all([
    queryClient.ensureQueryData(registerQuery(params.date, params.session)),
    queryClient.ensureQueryData(entrySummaryQuery(params.date)),
  ]);
  return { ...params, canWrite: can(session, "daily-entries:write") };
}

const registerIntent = z.discriminatedUnion("intent", [
  z.object({ intent: z.literal("save"), entries: z.array(createEntrySchema).min(1) }),
  z.object({ intent: z.literal("add"), entry: createEntrySchema }),
  z.object({ intent: z.literal("update"), id: idSchema, changes: updateEntrySchema }),
  z.object({ intent: z.literal("delete"), id: idSchema }),
]);

/** JSON actions from the register grid and its dialogs. */
export async function registerAction({ request }: ActionFunctionArgs): Promise<FormResult<Entry[]>> {
  const body: unknown = await request.json();
  const parsed = registerIntent.safeParse(body);
  if (!parsed.success) return { ok: false, message: "Something in the list is not valid. Reload the page.", fieldErrors: {} };
  const input = parsed.data;
  try {
    let result: FormResult<Entry[]>;
    if (input.intent === "save") {
      const saved = await saveEntries(input.entries);
      result = { ok: true, message: `${saved.length} entr${saved.length === 1 ? "y" : "ies"} saved`, data: saved };
    } else if (input.intent === "add") {
      const saved = await addEntry(input.entry);
      result = { ok: true, message: `Saved for ${saved.customer_name}`, data: [saved] };
    } else if (input.intent === "update") {
      const saved = await updateEntry(input.id, input.changes);
      result = { ok: true, message: `Updated ${saved.customer_name}`, data: [saved] };
    } else {
      await deleteEntry(input.id);
      result = { ok: true, message: "Entry removed", data: [] };
    }
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: entryKeys.all }),
      queryClient.invalidateQueries({ queryKey: customerKeys.all }),
      // Milk stock ("given to customers") and the home screen are worked out from the entries on the server.
      queryClient.invalidateQueries({ queryKey: stockKeys.all }),
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
    ]);
    return result;
  } catch (error) {
    return failureFrom(error);
  }
}
