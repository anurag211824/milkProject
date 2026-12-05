import {
  planRuleIssues, type ActivePlansQuery, type CreatePlanInput, type Pagination, type Plan, type PlanInput,
  type PlansQuery, type UpdatePlanInput,
} from "@milk/shared";
import { isPgError } from "../../db/pgErrors.js";
import { queryOne, type Queryable } from "../../db/query.js";
import { withTransaction } from "../../db/transaction.js";
import { ApiError } from "../../kernel/ApiError.js";
import { addDays, todayInBusinessTz } from "../../kernel/dates.js";
import { formatDay } from "../../kernel/format.js";
import { buildPagination } from "../../kernel/pagination.js";
import { writeAudit, type AuditContext } from "../audit-logs/audit.repository.js";
import * as repo from "./plans.repository.js";

export async function list(q: PlansQuery): Promise<{ rows: Plan[]; pagination: Pagination }> {
  const { rows, total } = await repo.listPlans(q, todayInBusinessTz());
  return { rows: rows.map(repo.toPlan), pagination: buildPagination(q, total) };
}

export async function listActive(q: ActivePlansQuery): Promise<{ rows: Plan[]; pagination: Pagination }> {
  const today = todayInBusinessTz();
  const { rows, total } = await repo.listActivePlans(q, q.date ?? today, today);
  return { rows: rows.map(repo.toPlan), pagination: buildPagination(q, total) };
}

export async function get(id: number, db?: Queryable): Promise<Plan> {
  const row = await repo.findPlanById(id, todayInBusinessTz(), db);
  if (!row) throw ApiError.notFound("Plan not found");
  return repo.toPlan(row);
}

/** The plan covering today, or null. */
export async function activeFor(customerId: number): Promise<Plan | null> {
  if (!(await queryOne<{ id: number }>("SELECT id FROM customers WHERE id = $1", [customerId]))) {
    throw ApiError.notFound("Customer not found");
  }
  const today = todayInBusinessTz();
  const row = await repo.findPlanOn(customerId, today, today);
  return row ? repo.toPlan(row) : null;
}

function overlapMessage(): ApiError {
  return ApiError.conflict("This customer already has a plan for these dates. Use 'Change plan' to start a new plan from a date.");
}

/** Inserts a plan for a customer whose row is already locked. Used by plan create and customer create. */
export async function insertForCustomer(customerId: number, input: PlanInput, db: Queryable): Promise<number> {
  try {
    return await repo.insertPlan(
      {
        customer_id: customerId,
        morning_qty: input.morning_qty,
        evening_qty: input.evening_qty,
        price_agreed: input.price_agreed,
        default_price: input.default_price ?? input.price_agreed,
        is_home_delivery: input.is_home_delivery,
        delivery_charge_per_day: input.is_home_delivery ? input.delivery_charge_per_day : 0,
        model: input.model,
        start_date: input.start_date,
        end_date: input.end_date ?? null,
      },
      db,
    );
  } catch (error) {
    if (isPgError(error) && error.code === "23P01") throw overlapMessage();
    throw error;
  }
}

async function lockCustomer(customerId: number, db: Queryable): Promise<void> {
  const customer = await queryOne<{ id: number }>("SELECT id FROM customers WHERE id = $1 FOR UPDATE", [customerId], db);
  if (!customer) throw ApiError.unprocessable("Customer not found", [{ path: "customer_id", message: "Choose an existing customer" }]);
}

/**
 * Creates a plan. With close_previous, the running plan ends the day before the new one starts,
 * so prices and quantities change from a date while old entries keep their captured rate.
 */
export async function create(input: CreatePlanInput, audit: AuditContext): Promise<Plan> {
  return withTransaction(async (client) => {
    await lockCustomer(input.customer_id, client);
    if (input.close_previous) {
      const running = await repo.findPlansFrom(input.customer_id, input.start_date, client);
      for (const plan of running) {
        if (plan.start_date >= input.start_date) {
          throw ApiError.conflict(`A plan already starts on ${formatDay(plan.start_date)}. Pick a later start date or edit that plan.`);
        }
        await repo.setPlanEnd(plan.id, addDays(input.start_date, -1), client);
      }
    }
    const id = await insertForCustomer(input.customer_id, input, client);
    const plan = await get(id, client);
    await writeAudit(audit, { action: "plans.create", entity: "customer_plans", entityId: id, after: plan }, client);
    return plan;
  });
}

/** Edits a plan that has no milk entries yet. Plans with entries are history: change them by starting a new plan. */
export async function update(id: number, input: UpdatePlanInput, audit: AuditContext): Promise<Plan> {
  return withTransaction(async (client) => {
    if (!(await repo.lockPlan(id, client))) throw ApiError.notFound("Plan not found");
    const before = await get(id, client);
    if (before.entry_count > 0) {
      throw ApiError.conflict(
        "This plan already has milk entries, so its history is kept. To change price or litres, use 'Change plan' to start a new plan from a date.",
      );
    }
    const next = {
      morning_qty: input.morning_qty ?? before.morning_qty,
      evening_qty: input.evening_qty ?? before.evening_qty,
      price_agreed: input.price_agreed ?? before.price_agreed,
      default_price: input.default_price ?? before.default_price,
      is_home_delivery: input.is_home_delivery ?? before.is_home_delivery,
      delivery_charge_per_day: input.delivery_charge_per_day ?? before.delivery_charge_per_day,
      model: input.model ?? before.model,
      start_date: input.start_date ?? before.start_date,
      end_date: input.end_date === undefined ? before.end_date : input.end_date,
    };
    if (!next.is_home_delivery) next.delivery_charge_per_day = 0;
    const issues = planRuleIssues(next);
    if (issues.length > 0) throw ApiError.unprocessable("Please correct the highlighted fields", issues);
    try {
      await repo.updatePlanValues(id, next, client);
    } catch (error) {
      if (isPgError(error) && error.code === "23P01") throw overlapMessage();
      throw error;
    }
    const after = await get(id, client);
    await writeAudit(audit, { action: "plans.update", entity: "customer_plans", entityId: id, before, after }, client);
    return after;
  });
}

/** Ends a plan on a date (default today). Entries after that date would be left without a plan, so they block it. */
export async function close(id: number, endDate: string | undefined, audit: AuditContext): Promise<Plan> {
  return withTransaction(async (client) => {
    if (!(await repo.lockPlan(id, client))) throw ApiError.notFound("Plan not found");
    const before = await get(id, client);
    const end = endDate ?? todayInBusinessTz();
    if (end < before.start_date) {
      throw ApiError.unprocessable("The end date must be on or after the start date", [
        { path: "end_date", message: `Pick ${formatDay(before.start_date)} or later` },
      ]);
    }
    const later = await repo.countEntriesAfter(before.customer_id, end, before.end_date, client);
    if (later > 0) {
      throw ApiError.conflict(`${later} milk entr${later === 1 ? "y is" : "ies are"} recorded after ${formatDay(end)} on this plan. Pick a later end date.`);
    }
    await repo.setPlanEnd(id, end, client);
    const after = await get(id, client);
    await writeAudit(audit, { action: "plans.close", entity: "customer_plans", entityId: id, before, after }, client);
    return after;
  });
}
