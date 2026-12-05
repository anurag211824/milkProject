import {
  reconciliationSchema, stockDaySchema, stockSchema,
  type CreateStockInput, type Reconciliation, type Stock, type StockDay, type UpdateStockInput,
} from "@milk/shared";
import { queryOptions } from "@tanstack/react-query";
import { apiGet, apiSend } from "../../../lib/axios";

export const fetchStockDay = (date: string): Promise<StockDay> => apiGet("/daily-stock/daily-summary", stockDaySchema, { params: { date } });
export const fetchReconciliation = (): Promise<Reconciliation> => apiGet("/daily-stock/reconciliation", reconciliationSchema);
export const createStock = (input: CreateStockInput): Promise<Stock> => apiSend("post", "/daily-stock", input, stockSchema);
export const updateStock = (id: number, changes: UpdateStockInput): Promise<Stock> => apiSend("patch", `/daily-stock/${id}`, changes, stockSchema);

export const stockKeys = {
  all: ["stock"] as const,
  day: (date: string) => ["stock", "day", date] as const,
  reconciliation: ["stock", "reconciliation"] as const,
};

/** Milking and the register fill the stock in on the server, so an open stock page refreshes itself (also for saves on other phones). */
export const stockDayQuery = (date: string) =>
  queryOptions({ queryKey: stockKeys.day(date), queryFn: () => fetchStockDay(date), refetchInterval: 30_000 });
export const reconciliationQuery = () =>
  queryOptions({ queryKey: stockKeys.reconciliation, queryFn: fetchReconciliation, refetchInterval: 60_000 });
