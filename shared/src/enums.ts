// Enum values from API reference section 14 ("Current model enum values").
export const ROLES = ["owner", "manager", "accountant", "supervisor", "milker", "delivery_boy", "helper", "vet"] as const;
export type Role = (typeof ROLES)[number];

export const LOGIN_ROLES = ROLES.filter((role): role is Exclude<Role, "helper"> => role !== "helper");

export const PLAN_MODELS = ["monthly", "weekly", "occasionally"] as const;
export type PlanModel = (typeof PLAN_MODELS)[number];

export const SESSIONS = ["morning", "evening"] as const;
export type Session = (typeof SESSIONS)[number];

export const ENTRY_STATUSES = ["present", "absent"] as const;
export type EntryStatus = (typeof ENTRY_STATUSES)[number];

export const FULFILLMENT_MODES = ["pickup", "home_delivery"] as const;
export type FulfillmentMode = (typeof FULFILLMENT_MODES)[number];

/** Stored bill statuses. "overdue" is computed, never stored. */
export const BILL_STATUSES = ["unpaid", "partial", "paid", "cancelled"] as const;
export type BillStatus = (typeof BILL_STATUSES)[number];

export const PAYMENT_MODES = ["cash", "upi", "bank"] as const;
export type PaymentMode = (typeof PAYMENT_MODES)[number];

export const MESSAGE_TYPES = ["bill", "reminder", "payment_receipt"] as const;
export type MessageType = (typeof MESSAGE_TYPES)[number];

export const MESSAGE_STATUSES = ["pending", "sent", "delivered", "read", "failed"] as const;
export type MessageStatus = (typeof MESSAGE_STATUSES)[number];

export const COW_STATUSES = ["active", "dry", "sold", "dead"] as const;
export type CowStatus = (typeof COW_STATUSES)[number];

export const HEALTH_STATUSES = ["healthy", "sick", "under_treatment", "recovered"] as const;
export type HealthStatus = (typeof HEALTH_STATUSES)[number];

export const EMPLOYEE_PAYMENT_TYPES = ["salary", "advance", "bonus"] as const;
export type EmployeePaymentType = (typeof EMPLOYEE_PAYMENT_TYPES)[number];

export const ATTENDANCE_STATUSES = ["present", "absent", "half_day", "leave"] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export const EXPENSE_CATEGORIES = ["feed", "medicine", "vet", "electricity", "transport", "maintenance", "other"] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const ENUMS = {
  role: ROLES,
  planModel: PLAN_MODELS,
  session: SESSIONS,
  entryStatus: ENTRY_STATUSES,
  fulfillmentMode: FULFILLMENT_MODES,
  billStatus: BILL_STATUSES,
  paymentMode: PAYMENT_MODES,
  messageType: MESSAGE_TYPES,
  messageStatus: MESSAGE_STATUSES,
  cowStatus: COW_STATUSES,
  healthStatus: HEALTH_STATUSES,
  employeePaymentType: EMPLOYEE_PAYMENT_TYPES,
  attendanceStatus: ATTENDANCE_STATUSES,
  expenseCategory: EXPENSE_CATEGORIES,
} as const;
