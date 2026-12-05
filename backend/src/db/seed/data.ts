// Base seed rows. Timestamps are India time (+05:30). Every row satisfies the CHECK constraints in 0001_core.sql.
export type SeedValue = string | number | boolean | null;
export type SeedRow = Readonly<Record<string, SeedValue>>;

export interface SeedLogin {
  employeeId: number;
  role: string;
  email: string;
  password: string;
}

/** Development logins. Helpers never get a login. */
export const SEED_LOGINS: readonly SeedLogin[] = [
  { employeeId: 1, role: "owner", email: "vikram.owner@example.test", password: "Owner@123" },
  { employeeId: 8, role: "manager", email: "manager@example.test", password: "Manager@123" },
  { employeeId: 3, role: "accountant", email: "pooja.accounts@example.test", password: "Accounts@123" },
  { employeeId: 2, role: "supervisor", email: "suresh.supervisor@example.test", password: "Super@123" },
  { employeeId: 5, role: "milker", email: "mohan.milker@example.test", password: "Milker@123" },
  { employeeId: 4, role: "delivery_boy", email: "ravi.delivery@example.test", password: "Delivery@123" },
  { employeeId: 6, role: "vet", email: "kavita.vet@example.test", password: "Vet@123" },
];

const emp = (id: number, name: string, role: string, email: string | null, joining: string, salary: number): SeedRow => ({
  id, name, phone: `98100000${String(id).padStart(2, "0")}`, email, password_hash: null, role,
  joining_date: joining, leaving_date: null, monthly_salary: salary, is_active: true,
  created_at: `${joining}T09:00:00+05:30`,
});

export const employees: SeedRow[] = [
  emp(1, "Vikram Singh", "owner", "vikram.owner@example.test", "2020-01-01", 0),
  emp(2, "Suresh Yadav", "supervisor", "suresh.supervisor@example.test", "2021-04-01", 18000),
  emp(3, "Pooja Verma", "accountant", "pooja.accounts@example.test", "2022-06-15", 16000),
  emp(4, "Ravi Kumar", "delivery_boy", "ravi.delivery@example.test", "2023-02-01", 12000),
  emp(5, "Mohan Lal", "milker", "mohan.milker@example.test", "2022-09-10", 11000),
  emp(6, "Dr. Kavita Rao", "vet", "kavita.vet@example.test", "2023-07-01", 8000),
  emp(7, "Ramesh Pal", "helper", null, "2024-03-01", 9000),
  emp(8, "Anil Mehta", "manager", "manager@example.test", "2024-01-01", 22000),
];

const cust = (id: number, name: string, whatsapp: string, address: string, active: boolean): SeedRow => ({
  id, name, whatsapp_no: whatsapp, address, is_active: active, created_at: "2026-10-01T10:00:00+05:30",
});

export const customers: SeedRow[] = [
  cust(1, "Rahul Sharma", "9876543210", "12 Shanti Nagar, near Hanuman Mandir", true),
  cust(2, "Priya Patel", "9876543211", "B-4 Green Park Society", true),
  cust(3, "Amit Gupta", "9876543212", "45 Station Road", true),
  cust(4, "Sunita Devi", "9876543213", "7 Gandhi Chowk", true),
  cust(5, "Deepak Joshi", "9876543214", "22 Old Market Lane", false),
];

const plan = (
  id: number, customerId: number, morning: number, evening: number, agreed: number, base: number,
  home: boolean, charge: number, model: string, start: string, end: string | null,
): SeedRow => ({
  id, customer_id: customerId, morning_qty: morning, evening_qty: evening, price_agreed: agreed,
  default_price: base, is_home_delivery: home, delivery_charge_per_day: charge, model, start_date: start, end_date: end,
});

export const customerPlans: SeedRow[] = [
  plan(1, 1, 2, 0, 65, 70, true, 5, "monthly", "2026-11-01", null),
  plan(2, 2, 1, 1, 60, 65, false, 0, "monthly", "2026-11-01", null),
  plan(3, 3, 1.5, 0, 62, 65, true, 5, "weekly", "2026-11-01", null),
  plan(4, 4, 0.5, 0.5, 66, 66, false, 0, "occasionally", "2026-11-01", null),
  plan(5, 5, 1, 0, 60, 65, false, 0, "monthly", "2026-10-01", "2026-11-15"),
];

export const bills: SeedRow[] = [
  {
    id: 1, customer_id: 1, bill_number: "MILK-2026-11-001", start_date: "2026-11-20", end_date: "2026-11-22",
    total_milk: 6, milk_charge: 390, delivery_charge: 15, previous_balance: 50, total_charge: 455,
    amount_paid: 200, due_date: "2026-11-29", bill_status: "partial", generated_at: "2026-11-23T09:00:00+05:30",
  },
  {
    id: 2, customer_id: 2, bill_number: "MILK-2026-11-002", start_date: "2026-11-20", end_date: "2026-11-22",
    total_milk: 6, milk_charge: 360, delivery_charge: 0, previous_balance: 0, total_charge: 360,
    amount_paid: 360, due_date: "2026-11-29", bill_status: "paid", generated_at: "2026-11-23T09:10:00+05:30",
  },
];

let entryId = 0;
function entry(
  customerId: number, date: string, session: "morning" | "evening", qty: number, rate: number,
  mode: "pickup" | "home_delivery", billId: number | null, deliveredAt: string | null,
): SeedRow {
  entryId += 1;
  const present = qty > 0;
  return {
    id: entryId, customer_id: customerId, entry_date: date, session, milk_quantity: qty,
    status: present ? "present" : "absent", fulfillment_mode: mode, rate_at_time: rate,
    amount: Math.round(qty * rate * 100) / 100,
    delivered_by: deliveredAt ? 4 : null, delivered_at: deliveredAt ? `${date}T${deliveredAt}:00+05:30` : null,
    bill_id: billId, pickup_confirmed_at: null, pickup_confirmed_by: null,
  };
}

const DAYS = ["2026-11-20", "2026-11-21", "2026-11-22", "2026-11-23", "2026-11-24", "2026-11-25"] as const;
const billedDay = (date: string) => date <= "2026-11-22";

export const dailyEntries: SeedRow[] = [
  // Rahul: 2 L morning home delivery; absent on the 23rd.
  ...DAYS.map((d) =>
    d === "2026-11-23"
      ? entry(1, d, "morning", 0, 65, "home_delivery", null, null)
      : entry(1, d, "morning", 2, 65, "home_delivery", billedDay(d) ? 1 : null, "06:30"),
  ),
  // Priya: 1 L morning + 1 L evening pickup; absent on the evening of the 24th.
  ...DAYS.flatMap((d) => [
    entry(2, d, "morning", 1, 60, "pickup", billedDay(d) ? 2 : null, null),
    entry(2, d, "evening", d === "2026-11-24" ? 0 : 1, 60, "pickup", billedDay(d) ? 2 : null, null),
  ]),
  // Amit: 1.5 L morning home delivery, not billed yet.
  ...DAYS.map((d) => entry(3, d, "morning", 1.5, 62, "home_delivery", null, "06:45")),
  // Sunita: occasional pickups.
  entry(4, "2026-11-22", "morning", 0.5, 66, "pickup", null, null),
  entry(4, "2026-11-25", "evening", 0.5, 66, "pickup", null, null),
];

export const payments: SeedRow[] = [
  { id: 1, customer_id: 1, bill_id: 1, received_by: 2, amount: 200, paid_on: "2026-11-25", mode: "upi", note: "November partial payment" },
  { id: 2, customer_id: 2, bill_id: 2, received_by: 3, amount: 360, paid_on: "2026-11-24", mode: "cash", note: null },
  { id: 3, customer_id: 3, bill_id: null, received_by: 4, amount: 500, paid_on: "2026-11-25", mode: "cash", note: "Advance for November" },
];

const msg = (id: number, customerId: number, billId: number, type: string, phone: string, status: string, at: string): SeedRow => ({
  id, customer_id: customerId, bill_id: billId, type, phone, status,
  provider_message_id: `seed-wamid-${String(id).padStart(4, "0")}`, error_message: null, sent_by: 3,
  created_at: `${at}+05:30`, sent_at: `${at}+05:30`,
});

export const messageLogs: SeedRow[] = [
  msg(1, 1, 1, "bill", "9876543210", "delivered", "2026-11-23T09:05:00"),
  msg(2, 2, 2, "bill", "9876543211", "read", "2026-11-23T09:12:00"),
  msg(3, 2, 2, "payment_receipt", "9876543211", "delivered", "2026-11-24T18:20:00"),
];
