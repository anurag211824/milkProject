// The 185 endpoints of docs/Milk_Business_Complete_API_Reference.pdf (pages 3-17), by group.
export const CATALOGUE: Readonly<Record<string, readonly string[]>> = {
  System: ["GET /health", "GET /ready", "GET /meta/enums", "GET /meta/roles", "GET /meta/permissions"],
  Authentication: [
    "POST /auth/login", "POST /auth/logout", "POST /auth/refresh", "GET /auth/me", "PATCH /auth/change-password",
    "POST /auth/forgot-password", "POST /auth/reset-password", "GET /users", "PATCH /users/:id/access",
  ],
  Dashboard: [
    "GET /dashboard/summary", "GET /dashboard/today", "GET /dashboard/sales", "GET /dashboard/milk-production",
    "GET /dashboard/milk-sales", "GET /dashboard/collections", "GET /dashboard/outstanding", "GET /dashboard/expenses",
    "GET /dashboard/cow-summary", "GET /dashboard/employee-summary",
  ],
  Customers: [
    "GET /customers", "POST /customers", "GET /customers/:id", "PATCH /customers/:id", "PATCH /customers/:id/status",
    "GET /customers/:id/ledger", "GET /customers/:id/entries", "GET /customers/:id/bills", "GET /customers/:id/payments",
  ],
  "Customer plans": [
    "GET /customer-plans", "POST /customer-plans", "GET /customer-plans/:id", "PATCH /customer-plans/:id",
    "GET /customers/:customerId/plans", "GET /customers/:customerId/active-plan", "PATCH /customer-plans/:id/close",
    "GET /customer-plans/active",
  ],
  "Daily entries": [
    "GET /daily-entries", "POST /daily-entries", "POST /daily-entries/bulk", "GET /daily-entries/:id",
    "PATCH /daily-entries/:id", "DELETE /daily-entries/:id", "GET /daily-entries/summary", "GET /daily-entries/missing",
    "POST /daily-entries/:id/mark-absent", "GET /daily-entries/customer/:customerId/calendar",
  ],
  Deliveries: [
    "GET /deliveries", "GET /deliveries/today", "GET /deliveries/summary", "GET /deliveries/:entryId",
    "PATCH /deliveries/:entryId/complete", "GET /deliveries/employee/:employeeId", "GET /deliveries/pickups",
    "PATCH /deliveries/:entryId/pickup-confirm",
  ],
  Bills: [
    "GET /bills", "POST /bills/preview", "POST /bills/generate", "GET /bills/:id", "GET /bills/:id/entries",
    "GET /bills/:id/payments", "GET /bills/:id/receipt", "GET /bills/outstanding", "GET /bills/overdue",
    "GET /bills/customer/:customerId", "GET /bills/summary", "POST /bills/:id/cancel",
  ],
  Payments: [
    "GET /payments", "POST /payments", "GET /payments/:id", "GET /payments/customer/:customerId",
    "GET /payments/bill/:billId", "GET /payments/summary", "GET /payments/daily-report", "GET /payments/monthly-report",
    "POST /payments/:id/reverse", "GET /payments/unallocated",
  ],
  WhatsApp: [
    "GET /messages", "GET /messages/:id", "POST /messages/bills/:billId/send", "POST /messages/bills/:billId/remind",
    "POST /messages/payments/:paymentId/receipt", "POST /messages/:id/retry", "POST /webhooks/whatsapp",
    "GET /webhooks/whatsapp",
  ],
  Cows: [
    "GET /cows", "POST /cows", "GET /cows/:id", "PATCH /cows/:id", "PATCH /cows/:id/status", "GET /cows/:id/milk-records",
    "GET /cows/:id/health-records", "GET /cows/:id/feed-records", "GET /cows/:id/production-summary",
    "GET /cows/status-summary",
  ],
  "Milk production": [
    "GET /milk-records", "POST /milk-records", "POST /milk-records/bulk", "GET /milk-records/:id",
    "PATCH /milk-records/:id", "DELETE /milk-records/:id", "GET /milk-records/daily-summary",
    "GET /milk-records/monthly-summary", "GET /milk-records/cow-ranking", "GET /milk-records/no-milk",
  ],
  "Cow health": [
    "GET /cow-health-records", "POST /cow-health-records", "GET /cow-health-records/:id", "PATCH /cow-health-records/:id",
    "GET /cow-health-records/upcoming-checkups", "GET /cow-health-records/sick-cows", "GET /cow-health-records/cow/:cowId",
    "GET /cow-health-records/vet/:employeeId",
  ],
  "Cow feed": [
    "GET /cow-feed-records", "POST /cow-feed-records", "GET /cow-feed-records/:id", "PATCH /cow-feed-records/:id",
    "DELETE /cow-feed-records/:id", "GET /cow-feed-records/daily-summary", "GET /cow-feed-records/cost-summary",
    "GET /cow-feed-records/cow/:cowId",
  ],
  Stock: [
    "GET /daily-stock", "POST /daily-stock", "GET /daily-stock/:id", "PATCH /daily-stock/:id",
    "GET /daily-stock/daily-summary", "GET /daily-stock/monthly-summary", "GET /daily-stock/reconciliation",
    "GET /daily-stock/session/:session",
  ],
  Employees: [
    "GET /employees", "POST /employees", "GET /employees/:id", "PATCH /employees/:id", "PATCH /employees/:id/status",
    "GET /employees/:id/attendance", "GET /employees/:id/payments", "GET /employees/:id/deliveries",
    "GET /employees/role/:role",
  ],
  Attendance: [
    "GET /attendance", "POST /attendance", "POST /attendance/bulk", "GET /attendance/:id", "PATCH /attendance/:id",
    "GET /attendance/daily-report", "GET /attendance/monthly-report", "GET /attendance/employee/:employeeId",
    "GET /attendance/absentees",
  ],
  Payroll: [
    "GET /employee-payments", "POST /employee-payments", "GET /employee-payments/:id", "PATCH /employee-payments/:id",
    "GET /employee-payments/employee/:employeeId", "GET /employee-payments/monthly-summary",
    "GET /employee-payments/pending-salary", "GET /employee-payments/by-type/:type",
  ],
  Expenses: [
    "GET /expenses", "POST /expenses", "GET /expenses/:id", "PATCH /expenses/:id", "DELETE /expenses/:id",
    "GET /expenses/daily-summary", "GET /expenses/monthly-summary", "GET /expenses/category-summary",
  ],
  Reports: [
    "GET /reports/sales", "GET /reports/collections", "GET /reports/outstanding", "GET /reports/billing",
    "GET /reports/customer-wise-sales", "GET /reports/daily-milk-production", "GET /reports/cow-wise-production",
    "GET /reports/milk-stock", "GET /reports/delivery", "GET /reports/expenses", "GET /reports/profit-loss",
    "GET /reports/payroll", "GET /reports/attendance", "GET /reports/cow-health", "GET /reports/feed-consumption",
    "GET /reports/customer-ledger", "GET /reports/employee-performance", "GET /reports/export",
  ],
};
