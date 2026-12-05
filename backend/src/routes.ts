import { Router } from "express";
import type { RouteDefinition } from "./kernel/defineRoute.js";
import { mountRoutes } from "./kernel/mountRoutes.js";
import { attendanceRoutes } from "./modules/attendance/attendance.routes.js";
import { auditRoutes } from "./modules/audit-logs/audit.routes.js";
import { authRoutes } from "./modules/auth/auth.routes.js";
import { userRoutes } from "./modules/auth/users.routes.js";
import { billRoutes } from "./modules/bills/bills.routes.js";
import { feedRoutes } from "./modules/cow-feed-records/feed.routes.js";
import { healthRoutes } from "./modules/cow-health-records/health.routes.js";
import { cowRoutes } from "./modules/cows/cows.routes.js";
import { planRoutes } from "./modules/customer-plans/plans.routes.js";
import { dashboardRoutes } from "./modules/dashboard/dashboard.routes.js";
import { customerRoutes } from "./modules/customers/customers.routes.js";
import { entryRoutes } from "./modules/daily-entries/entries.routes.js";
import { stockRoutes } from "./modules/daily-stock/stock.routes.js";
import { deliveryRoutes } from "./modules/deliveries/deliveries.routes.js";
import { employeePaymentRoutes } from "./modules/employee-payments/employeePayments.routes.js";
import { employeeRoutes } from "./modules/employees/employees.routes.js";
import { expenseRoutes } from "./modules/expenses/expenses.routes.js";
import { messageRoutes } from "./modules/messages/messages.routes.js";
import { milkRoutes } from "./modules/milk-records/milk.routes.js";
import { paymentRoutes } from "./modules/payments/payments.routes.js";
import { reportRoutes } from "./modules/reports/reports.routes.js";
import { systemRoutes } from "./modules/system/system.routes.js";

/** Every API route, in module order. Mounted under /api/v1; static paths are sorted before :params. */
export const allRoutes: readonly RouteDefinition[] = [
  ...systemRoutes,
  ...authRoutes,
  ...userRoutes,
  ...customerRoutes,
  ...planRoutes,
  ...entryRoutes,
  ...deliveryRoutes,
  ...employeeRoutes,
  ...billRoutes,
  ...paymentRoutes,
  ...messageRoutes,
  ...cowRoutes,
  ...milkRoutes,
  ...healthRoutes,
  ...feedRoutes,
  ...stockRoutes,
  ...attendanceRoutes,
  ...employeePaymentRoutes,
  ...expenseRoutes,
  ...dashboardRoutes,
  ...reportRoutes,
  ...auditRoutes,
];

export function createApiRouter(): Router {
  const router = Router();
  mountRoutes(router, allRoutes);
  return router;
}
