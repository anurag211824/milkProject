import { EXPENSE_CATEGORIES } from "@milk/shared";
import type { LoaderFunctionArgs } from "react-router";
import { z } from "zod";
import { can, requirePermission } from "../../app/guards";
import { todayIso } from "../../lib/format";
import { queryClient } from "../../lib/queryClient";
import { expenseMonthQuery, expensesQuery } from "./api/expenses.api";

/** ?month=YYYY-MM (not after this month), ?category=, ?page= */
export function expenseParams(searchParams: URLSearchParams, today = todayIso()) {
  const current = today.slice(0, 7);
  const parsed = z
    .object({
      month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).catch(current),
      category: z.enum(EXPENSE_CATEGORIES).nullable().catch(null),
      page: z.coerce.number().int().min(1).catch(1),
    })
    .parse({ month: searchParams.get("month") ?? current, category: searchParams.get("category"), page: searchParams.get("page") ?? 1 });
  return { ...parsed, month: parsed.month > current ? current : parsed.month };
}

export async function expensesLoader({ request }: LoaderFunctionArgs) {
  const session = await requirePermission(request, "expenses:read");
  const params = expenseParams(new URL(request.url).searchParams);
  await Promise.all([
    queryClient.ensureQueryData(expensesQuery(params.month, params.category, params.page)),
    queryClient.ensureQueryData(expenseMonthQuery(params.month)),
  ]);
  return { canWrite: can(session, "expenses:write"), canSeeCows: can(session, "cows:read") };
}
