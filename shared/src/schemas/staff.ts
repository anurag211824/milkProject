import { z } from "zod";
import { ATTENDANCE_STATUSES, EMPLOYEE_PAYMENT_TYPES, EXPENSE_CATEGORIES, PAYMENT_MODES, ROLES } from "../enums.js";
import { dateSchema, emailSchema, idSchema, indianMobileSchema, listQueryShape, moneySchema, positiveMoneySchema, queryBoolean, textSchema } from "./common.js";

const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use YYYY-MM");

// ---------- Employees ----------

export const createEmployeeSchema = z
  .object({
    name: textSchema("the name", 100),
    phone: indianMobileSchema,
    email: emailSchema.optional(),
    role: z.enum(ROLES),
    joining_date: dateSchema,
    monthly_salary: moneySchema,
  })
  .strict();
export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;

export const updateEmployeeSchema = z
  .object({
    name: textSchema("the name", 100).optional(),
    phone: indianMobileSchema.optional(),
    email: emailSchema.nullable().optional(),
    role: z.enum(ROLES).optional(),
    joining_date: dateSchema.optional(),
    monthly_salary: moneySchema.optional(),
  })
  .strict()
  .refine((value) => Object.values(value).some((item) => item !== undefined), { message: "Change at least one field" });
export type UpdateEmployeeInput = z.infer<typeof updateEmployeeSchema>;

export const employeeStatusSchema = z
  .object({ is_active: z.boolean(), leaving_date: dateSchema.optional() })
  .strict();
export type EmployeeStatusInput = z.infer<typeof employeeStatusSchema>;

export const employeesQuerySchema = z
  .object({
    ...listQueryShape,
    role: z.enum(ROLES).optional(),
    is_active: queryBoolean.optional(),
    search: z.string().trim().max(100).optional(),
    joiningDate: dateSchema.optional(),
    sortBy: z.enum(["name", "role", "joining_date"]).default("name"),
  })
  .strict();
export type EmployeesQuery = z.infer<typeof employeesQuerySchema>;

export const employeeListItemSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  phone: z.string(),
  role: z.enum(ROLES),
  is_active: z.boolean(),
  email: z.string().nullable().optional(),
  joining_date: z.string().optional(),
  leaving_date: z.string().nullable().optional(),
  monthly_salary: z.number().optional(),
  has_login: z.boolean().optional(),
  /** This month's attendance rate (present 1, half day 0.5, leave 1) over marked days; null when none marked. */
  attendance_rate_month: z.number().nullable(),
});
export type EmployeeListItem = z.infer<typeof employeeListItemSchema>;

// ---------- Attendance ----------

const attendanceShape = {
  employee_id: idSchema,
  attendance_date: dateSchema,
  status: z.enum(ATTENDANCE_STATUSES),
  note: z.string().trim().max(300).optional(),
};

export const createAttendanceSchema = z.object(attendanceShape).strict();
export type CreateAttendanceInput = z.infer<typeof createAttendanceSchema>;

export const bulkAttendanceSchema = z
  .object({ records: z.array(createAttendanceSchema).min(1, "Mark at least one person").max(300) })
  .strict();
export type BulkAttendanceInput = z.infer<typeof bulkAttendanceSchema>;

export const updateAttendanceSchema = z
  .object({ status: z.enum(ATTENDANCE_STATUSES).optional(), note: z.string().trim().max(300).nullable().optional() })
  .strict()
  .refine((value) => value.status !== undefined || value.note !== undefined, { message: "Change at least one field" });
export type UpdateAttendanceInput = z.infer<typeof updateAttendanceSchema>;

export const attendanceQuerySchema = z
  .object({
    ...listQueryShape,
    employee_id: idSchema.optional(),
    attendance_date: dateSchema.optional(),
    date: dateSchema.optional(),
    month: monthSchema.optional(),
    status: z.enum(ATTENDANCE_STATUSES).optional(),
    order: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict();
export type AttendanceQuery = z.infer<typeof attendanceQuerySchema>;

export const attendanceRecordSchema = z.object({
  id: z.number().int(),
  employee_id: z.number().int(),
  employee_name: z.string(),
  role: z.enum(ROLES),
  attendance_date: z.string(),
  status: z.enum(ATTENDANCE_STATUSES),
  note: z.string().nullable(),
});
export type AttendanceRecord = z.infer<typeof attendanceRecordSchema>;

export const attendanceDaySchema = z.object({
  date: z.string(),
  counts: z.object({
    present: z.number().int(),
    half_day: z.number().int(),
    leave: z.number().int(),
    absent: z.number().int(),
    not_marked: z.number().int(),
  }),
  people: z.array(
    z.object({
      employee_id: z.number().int(),
      employee_name: z.string(),
      role: z.enum(ROLES),
      record: attendanceRecordSchema.nullable(),
    }),
  ),
});
export type AttendanceDay = z.infer<typeof attendanceDaySchema>;

export const attendanceMonthSchema = z.object({
  month: z.string(),
  days_in_month: z.number().int(),
  employees: z.array(
    z.object({
      employee_id: z.number().int(),
      employee_name: z.string(),
      role: z.enum(ROLES),
      present: z.number().int(),
      half_day: z.number().int(),
      leave: z.number().int(),
      absent: z.number().int(),
      not_marked: z.number().int(),
      attendance_rate: z.number().nullable(),
    }),
  ),
});
export type AttendanceMonth = z.infer<typeof attendanceMonthSchema>;

// ---------- Payroll ----------

export const createEmployeePaymentSchema = z
  .object({
    employee_id: idSchema,
    amount: positiveMoneySchema,
    type: z.enum(EMPLOYEE_PAYMENT_TYPES),
    /** The month the money is for, YYYY-MM. */
    for_month: monthSchema,
    paid_on: dateSchema.optional(),
    mode: z.enum(PAYMENT_MODES),
    note: z.string().trim().max(500).optional(),
  })
  .strict();
export type CreateEmployeePaymentInput = z.infer<typeof createEmployeePaymentSchema>;

export const updateEmployeePaymentSchema = z
  .object({
    amount: positiveMoneySchema.optional(),
    type: z.enum(EMPLOYEE_PAYMENT_TYPES).optional(),
    for_month: monthSchema.optional(),
    paid_on: dateSchema.optional(),
    mode: z.enum(PAYMENT_MODES).optional(),
    note: z.string().trim().max(500).nullable().optional(),
  })
  .strict()
  .refine((value) => Object.values(value).some((item) => item !== undefined), { message: "Change at least one field" });
export type UpdateEmployeePaymentInput = z.infer<typeof updateEmployeePaymentSchema>;

export const employeePaymentsQuerySchema = z
  .object({
    ...listQueryShape,
    employee_id: idSchema.optional(),
    type: z.enum(EMPLOYEE_PAYMENT_TYPES).optional(),
    for_month: monthSchema.optional(),
    paid_on: dateSchema.optional(),
    mode: z.enum(PAYMENT_MODES).optional(),
    order: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict();
export type EmployeePaymentsQuery = z.infer<typeof employeePaymentsQuerySchema>;

export const employeePaymentSchema = z.object({
  id: z.number().int(),
  employee_id: z.number().int(),
  employee_name: z.string(),
  amount: z.number(),
  type: z.enum(EMPLOYEE_PAYMENT_TYPES),
  for_month: z.string(),
  paid_on: z.string(),
  mode: z.enum(PAYMENT_MODES),
  note: z.string().nullable(),
});
export type EmployeePayment = z.infer<typeof employeePaymentSchema>;

export const monthParamsQuerySchema = z.object({ month: monthSchema.optional() }).strict();
export const paymentTypeParamsSchema = z.object({ type: z.enum(EMPLOYEE_PAYMENT_TYPES) }).strict();

export const payrollMonthSchema = z.object({
  month: z.string(),
  salary: z.number(),
  advance: z.number(),
  bonus: z.number(),
  total: z.number(),
  by_mode: z.object({ cash: z.number(), upi: z.number(), bank: z.number() }),
  employees: z.array(z.object({ employee_id: z.number().int(), employee_name: z.string(), salary: z.number(), advance: z.number(), bonus: z.number() })),
});
export type PayrollMonth = z.infer<typeof payrollMonthSchema>;

export const pendingSalarySchema = z.object({
  month: z.string(),
  days_in_month: z.number().int(),
  basis: z.string(),
  employees: z.array(
    z.object({
      employee_id: z.number().int(),
      employee_name: z.string(),
      role: z.enum(ROLES),
      monthly_salary: z.number(),
      paid_days: z.number(),
      marked_days: z.number().int(),
      earned: z.number(),
      salary_paid: z.number(),
      advances: z.number(),
      /** earned - salary paid - advances; negative means the advance is more than earned so far. */
      pending: z.number(),
    }),
  ),
  total_pending: z.number(),
});
export type PendingSalary = z.infer<typeof pendingSalarySchema>;

// ---------- Expenses ----------

export const createExpenseSchema = z
  .object({
    expense_date: dateSchema,
    category: z.enum(EXPENSE_CATEGORIES),
    amount: positiveMoneySchema,
    cow_id: idSchema.optional(),
    mode: z.enum(PAYMENT_MODES),
    note: z.string().trim().max(500).optional(),
  })
  .strict();
export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;

export const updateExpenseSchema = z
  .object({
    expense_date: dateSchema.optional(),
    category: z.enum(EXPENSE_CATEGORIES).optional(),
    amount: positiveMoneySchema.optional(),
    cow_id: idSchema.nullable().optional(),
    mode: z.enum(PAYMENT_MODES).optional(),
    note: z.string().trim().max(500).nullable().optional(),
  })
  .strict()
  .refine((value) => Object.values(value).some((item) => item !== undefined), { message: "Change at least one field" });
export type UpdateExpenseInput = z.infer<typeof updateExpenseSchema>;

export const expensesQuerySchema = z
  .object({
    ...listQueryShape,
    category: z.enum(EXPENSE_CATEGORIES).optional(),
    expense_date: dateSchema.optional(),
    startDate: dateSchema.optional(),
    endDate: dateSchema.optional(),
    cow_id: idSchema.optional(),
    mode: z.enum(PAYMENT_MODES).optional(),
    recorded_by: idSchema.optional(),
    order: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict();
export type ExpensesQuery = z.infer<typeof expensesQuerySchema>;

export const expenseSchema = z.object({
  id: z.number().int(),
  expense_date: z.string(),
  category: z.enum(EXPENSE_CATEGORIES),
  amount: z.number(),
  cow_id: z.number().int().nullable(),
  cow_name: z.string().nullable(),
  mode: z.enum(PAYMENT_MODES),
  note: z.string().nullable(),
  recorded_by: z.number().int().nullable(),
  recorded_by_name: z.string().nullable(),
});
export type Expense = z.infer<typeof expenseSchema>;

const categoryTotals = z.array(z.object({ category: z.enum(EXPENSE_CATEGORIES), amount: z.number(), count: z.number().int() }));

export const expenseCategorySummarySchema = z.object({
  start_date: z.string(),
  end_date: z.string(),
  basis: z.string(),
  total: z.number(),
  categories: categoryTotals,
});
export type ExpenseCategorySummary = z.infer<typeof expenseCategorySummarySchema>;

export const expenseDailySummarySchema = z.object({
  start_date: z.string(),
  end_date: z.string(),
  days: z.array(z.object({ date: z.string(), amount: z.number(), count: z.number().int() })),
});
export type ExpenseDailySummary = z.infer<typeof expenseDailySummarySchema>;

export const expenseMonthlySummarySchema = z.object({
  month: z.string(),
  total: z.number(),
  categories: categoryTotals,
  days: z.array(z.object({ date: z.string(), amount: z.number() })),
});
export type ExpenseMonthlySummary = z.infer<typeof expenseMonthlySummarySchema>;
