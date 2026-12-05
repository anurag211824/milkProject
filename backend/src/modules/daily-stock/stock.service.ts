import type { AuthUser, CreateStockInput, Pagination, Session, Stock, StockQuery, UpdateStockInput } from "@milk/shared";
import { isPgError } from "../../db/pgErrors.js";
import { queryOne, type Queryable } from "../../db/query.js";
import { withTransaction } from "../../db/transaction.js";
import { ApiError } from "../../kernel/ApiError.js";
import { todayInBusinessTz } from "../../kernel/dates.js";
import { formatDay } from "../../kernel/format.js";
import { dec } from "../../kernel/money.js";
import { buildPagination } from "../../kernel/pagination.js";
import { writeAudit, type AuditContext } from "../audit-logs/audit.repository.js";
import * as repo from "./stock.repository.js";

export async function list(q: StockQuery): Promise<{ rows: Stock[]; pagination: Pagination }> {
  const { rows, total } = await repo.listStock(q);
  return { rows: rows.map(repo.toStock), pagination: buildPagination(q, total) };
}

export async function get(id: number, db?: Queryable): Promise<Stock> {
  const row = await repo.findStock(id, db);
  if (!row) throw ApiError.notFound("Stock record not found");
  return repo.toStock(row);
}

/** Produced and sold for one date and session, from the source records. */
export async function recordedFor(date: string, session: Session, db?: Queryable): Promise<{ produced: string; sold: string }> {
  const rows = await repo.recordedBetween(date, date, db);
  const row = rows.find((r) => r.session === session);
  return { produced: dec(row?.produced ?? "0").toFixed(3), sold: dec(row?.sold ?? "0").toFixed(3) };
}

/** Saves a session's stock. Produced and sold default to what the milk records and daily entries say. */
export async function create(input: CreateStockInput, user: AuthUser, audit: AuditContext): Promise<Stock> {
  if (input.stock_date > todayInBusinessTz()) {
    throw ApiError.unprocessable("Stock cannot be saved for a future day", [{ path: "stock_date", message: "Pick today or earlier" }]);
  }
  try {
    return await withTransaction(async (client) => {
      const recorded = await recordedFor(input.stock_date, input.session, client);
      const row = await queryOne<{ id: number }>(
        `INSERT INTO daily_stock (stock_date, session, milk_produced, milk_sold, milk_wasted, note, recorded_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
        [
          input.stock_date, input.session,
          input.milk_produced === undefined ? recorded.produced : input.milk_produced.toFixed(3),
          input.milk_sold === undefined ? recorded.sold : input.milk_sold.toFixed(3),
          input.milk_wasted.toFixed(3), input.note || null, user.id,
        ],
        client,
      );
      if (!row) throw new Error("Stock insert returned no row");
      const stock = await get(row.id, client);
      await writeAudit(audit, { action: "stock.create", entity: "daily_stock", entityId: row.id, after: stock }, client);
      return stock;
    });
  } catch (error) {
    if (isPgError(error) && error.code === "23505") {
      throw ApiError.conflict(`Stock for ${formatDay(input.stock_date)} ${input.session} is already saved. Open it to make changes.`);
    }
    throw error;
  }
}

export async function update(id: number, input: UpdateStockInput, audit: AuditContext): Promise<Stock> {
  return withTransaction(async (client) => {
    await client.query("SELECT id FROM daily_stock WHERE id = $1 FOR UPDATE", [id]);
    const before = await get(id, client);
    const recorded = input.use_recorded_figures ? await recordedFor(before.stock_date, before.session, client) : null;
    const produced = recorded?.produced ?? (input.milk_produced ?? before.milk_produced).toFixed(3);
    const sold = recorded?.sold ?? (input.milk_sold ?? before.milk_sold).toFixed(3);
    const note = input.note === undefined ? before.note : input.note;
    await client.query(
      "UPDATE daily_stock SET milk_produced = $2, milk_sold = $3, milk_wasted = $4, note = $5 WHERE id = $1",
      [id, produced, sold, (input.milk_wasted ?? before.milk_wasted).toFixed(3), note],
    );
    const after = await get(id, client);
    await writeAudit(audit, { action: "stock.update", entity: "daily_stock", entityId: id, before, after }, client);
    return after;
  });
}
