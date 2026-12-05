/** Plain words for what was changed. Unknown names fall back to a readable version of the raw name. */
const ENTITY: Readonly<Record<string, { label: string; link?: string }>> = {
  employees: { label: "Staff", link: "/staff" },
  customers: { label: "Customer", link: "/customers" },
  customer_plans: { label: "Milk plan" },
  daily_entries: { label: "Register entry" },
  bills: { label: "Bill", link: "/bills" },
  payments: { label: "Payment" },
  message_logs: { label: "WhatsApp message" },
  cows: { label: "Cow", link: "/cows" },
  daily_milk_records: { label: "Milk record" },
  cow_health_records: { label: "Health check" },
  cow_feed_records: { label: "Feed record" },
  daily_stock: { label: "Milk stock" },
  employee_attendance: { label: "Attendance" },
  employee_payments: { label: "Staff payment" },
  expenses: { label: "Expense" },
};

const VERB: Readonly<Record<string, string>> = {
  create: "added",
  update: "changed",
  delete: "deleted",
  generate: "made",
  cancel: "cancelled",
  reverse: "reversed",
  leave: "marked as left",
  rejoin: "marked as working",
  status: "status changed",
  close: "ended",
  complete: "marked delivered",
  change: "password changed",
  reset: "password reset",
  enable: "login turned on",
  disable: "login turned off",
};

const readable = (raw: string) => raw.replaceAll("_", " ").replaceAll(".", " ");

export function entityLabel(entity: string): string {
  return ENTITY[entity]?.label ?? readable(entity);
}

/** "Expense added", "Bill cancelled", or a readable form of the raw action. */
export function actionLabel(action: string, entity: string): string {
  const verb = action.split(".").pop() ?? action;
  const word = VERB[verb];
  return word ? `${entityLabel(entity)} ${word}` : readable(action);
}

/** In-app page for the changed record, when it has one. */
export function entityLink(entity: string, id: string | null): string | null {
  const base = ENTITY[entity]?.link;
  return base && id && /^\d+$/.test(id) ? `${base}/${id}` : null;
}
