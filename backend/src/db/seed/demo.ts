import type { PaymentMode, Session } from "@milk/shared";
import { addDays, eachDate, endOfMonth, startOfMonth, todayInBusinessTz } from "../../kernel/dates.js";
import { dec } from "../../kernel/money.js";
import { findAuthUserById } from "../../modules/auth/auth.service.js";
import * as billing from "../../modules/bills/billing.service.js";
import * as payments from "../../modules/payments/payments.service.js";
import { query, queryOne } from "../query.js";

/** Small deterministic PRNG so the demo looks the same on every machine for the same day. */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface DemoCustomer {
  name: string;
  address: string;
  morning: number;
  evening: number;
}

const DEMO_CUSTOMERS: readonly DemoCustomer[] = [
  { name: "Anjali Mehra", address: "14 Lake View Colony", morning: 1, evening: 0.5 },
  { name: "Rakesh Yadav", address: "3 Shiv Mandir Gali", morning: 1.5, evening: 0 },
  { name: "Kavita Singh", address: "A-12 Sunrise Apartments", morning: 2, evening: 1 },
  { name: "Mohit Agarwal", address: "88 Civil Lines", morning: 0.5, evening: 0.5 },
  { name: "Neha Kapoor", address: "21 Rose Garden Road", morning: 1, evening: 0 },
  { name: "Sanjay Mishra", address: "5 Tilak Nagar", morning: 1.5, evening: 1 },
  { name: "Pooja Bansal", address: "C-7 Shanti Vihar", morning: 1, evening: 0.5 },
  { name: "Arvind Chauhan", address: "40 Nehru Marg", morning: 2, evening: 0 },
  { name: "Meena Kumari", address: "9 Patel Chowk", morning: 0.5, evening: 0.5 },
  { name: "Vivek Tiwari", address: "17 Ashok Vihar", morning: 1, evening: 1 },
  { name: "Shalini Rao", address: "B-2 Palm Residency", morning: 1.5, evening: 0 },
  { name: "Harish Pandey", address: "61 Gandhi Road", morning: 1, evening: 0.5 },
  { name: "Rekha Saxena", address: "28 Subhash Nagar", morning: 1, evening: 1 },
  { name: "Gopal Verma", address: "2 Krishna Colony", morning: 2, evening: 0 },
  { name: "Nisha Jain", address: "D-9 Mahavir Enclave", morning: 0.5, evening: 0.5 },
  { name: "Imran Khan", address: "11 Masjid Road", morning: 1, evening: 0.5 },
];

/** WhatsApp numbers 9000000101-116 mark demo customers; their presence means the demo was already added. */
const demoPhone = (index: number) => `90000001${String(index + 1).padStart(2, "0")}`;
const MODES: readonly PaymentMode[] = ["cash", "upi", "bank", "upi"];
const SESSIONS: readonly Session[] = ["morning", "evening"];

export interface DemoResult {
  added: boolean;
  summary: string[];
}

async function personWithRole(role: string): Promise<number> {
  const row = await queryOne<{ id: number }>("SELECT id FROM employees WHERE role = $1 AND is_active ORDER BY id LIMIT 1", [role]);
  if (!row) throw new Error(`The demo needs an active ${role}. Run "npm run db:seed" on an empty database first.`);
  return row.id;
}

function nextMonthStart(first: string): string {
  return addDays(endOfMonth(first), 1);
}

/**
 * Adds three months of lifelike activity on top of the base seed: 16 customers with plans, daily entries
 * and deliveries, bills for each finished month (made with the real billing code), payments, expenses,
 * salaries, milk stock and any missing attendance or milk records. Safe to run twice.
 */
export async function addDemoData(): Promise<DemoResult> {
  if (await queryOne("SELECT id FROM customers WHERE whatsapp_no = $1", [demoPhone(0)])) {
    return { added: false, summary: ["Demo data is already in this database. Nothing was changed."] };
  }
  const today = todayInBusinessTz();
  const yesterday = addDays(today, -1);
  const currentMonth = startOfMonth(today);
  const demoStart = startOfMonth(addDays(startOfMonth(addDays(currentMonth, -1)), -1));
  const random = seededRandom(Number(demoStart.replaceAll("-", "")));
  const owner = await findAuthUserById(await personWithRole("owner"));
  if (!owner) throw new Error("The owner must be able to sign in to record demo bills and payments.");
  const deliveryBoy = await personWithRole("delivery_boy");
  const supervisor = await personWithRole("supervisor");
  const accountant = await personWithRole("accountant");
  const audit = { actorId: owner.id, requestId: "demo-seed" };
  const summary: string[] = [];

  // Customers and plans: three in four get home delivery.
  const customers: { id: number; plan: DemoCustomer; rate: number; home: boolean }[] = [];
  for (const [index, person] of DEMO_CUSTOMERS.entries()) {
    const home = index % 4 !== 3;
    const rate = 60 + (index % 5) * 2;
    const row = await queryOne<{ id: number }>(
      "INSERT INTO customers (name, whatsapp_no, address) VALUES ($1, $2, $3) RETURNING id",
      [person.name, demoPhone(index), person.address],
    );
    if (!row) throw new Error("Customer insert failed");
    await query(
      `INSERT INTO customer_plans (customer_id, morning_qty, evening_qty, price_agreed, default_price, is_home_delivery, delivery_charge_per_day, model, start_date)
       VALUES ($1, $2, $3, $4, 70, $5, $6, $7, $8)`,
      [row.id, person.morning, person.evening, rate, home, home ? 5 : 0, index % 6 === 5 ? "weekly" : "monthly", demoStart],
    );
    customers.push({ id: row.id, plan: person, rate, home });
  }
  summary.push(`${customers.length} customers with milk plans from ${demoStart}`);

  // Daily register up to yesterday: a few missed sessions and some extra half litres; deliveries and pickups marked done.
  const entries = { customer: [] as number[], date: [] as string[], session: [] as string[], qty: [] as string[], status: [] as string[], mode: [] as string[],
    rate: [] as string[], amount: [] as string[], deliveredBy: [] as (number | null)[], deliveredAt: [] as (string | null)[], pickedAt: [] as (string | null)[], pickedBy: [] as (number | null)[] };
  for (const date of eachDate(demoStart, yesterday)) {
    for (const customer of customers) {
      for (const session of SESSIONS) {
        const planned = session === "morning" ? customer.plan.morning : customer.plan.evening;
        if (planned === 0) continue;
        const absent = random() < 0.04;
        const qty = absent ? dec(0) : dec(planned).plus(random() < 0.08 ? 0.5 : 0);
        const time = session === "morning" ? "06:45" : "18:30";
        entries.customer.push(customer.id);
        entries.date.push(date);
        entries.session.push(session);
        entries.qty.push(qty.toFixed(3));
        entries.status.push(absent ? "absent" : "present");
        entries.mode.push(customer.home ? "home_delivery" : "pickup");
        entries.rate.push(customer.rate.toFixed(2));
        entries.amount.push(qty.times(customer.rate).toDecimalPlaces(2).toFixed(2));
        entries.deliveredBy.push(customer.home && !absent ? deliveryBoy : null);
        entries.deliveredAt.push(customer.home && !absent ? `${date}T${time}:00+05:30` : null);
        entries.pickedAt.push(!customer.home && !absent ? `${date}T${time}:00+05:30` : null);
        entries.pickedBy.push(!customer.home && !absent ? supervisor : null);
      }
    }
  }
  await query(
    `INSERT INTO daily_entries (customer_id, entry_date, session, milk_quantity, status, fulfillment_mode, rate_at_time, amount,
       delivered_by, delivered_at, pickup_confirmed_at, pickup_confirmed_by)
     SELECT * FROM unnest($1::int[], $2::date[], $3::text[], $4::numeric[], $5::text[], $6::text[], $7::numeric[], $8::numeric[],
       $9::int[], $10::timestamptz[], $11::timestamptz[], $12::int[])
     ON CONFLICT (customer_id, entry_date, session) DO NOTHING`,
    [entries.customer, entries.date, entries.session, entries.qty, entries.status, entries.mode, entries.rate, entries.amount,
      entries.deliveredBy, entries.deliveredAt, entries.pickedAt, entries.pickedBy],
  );
  summary.push(`${entries.customer.length} register entries (${demoStart} to ${yesterday})`);

  // Each finished month: bills made with the real billing code, then most of them paid early the next month.
  let billCount = 0;
  let paymentCount = 0;
  for (let first = demoStart; first < currentMonth; first = nextMonthStart(first)) {
    const last = endOfMonth(first);
    for (const [index, customer] of customers.entries()) {
      const bill = await billing.generate({ customer_id: customer.id, start_date: first, end_date: last }, audit);
      await query("UPDATE bills SET generated_at = ($2::date + time '09:00') AT TIME ZONE 'Asia/Kolkata' WHERE id = $1", [bill.id, addDays(last, 1)]);
      billCount += 1;
      if (index % 8 === 7) continue; // left unpaid: it moves into next month's bill
      const amount = index % 8 === 6 ? dec(bill.outstanding).div(2).toDecimalPlaces(0) : dec(bill.outstanding);
      const paidOn = addDays(last, 3 + (index % 10));
      if (amount.lte(0) || paidOn > yesterday) continue;
      await payments.create(
        { customer_id: customer.id, bill_id: bill.id, amount: amount.toNumber(), paid_on: paidOn, mode: MODES[index % MODES.length] ?? "cash",
          received_by: customer.home && index % 2 === 0 ? deliveryBoy : owner.id },
        owner,
        audit,
      );
      paymentCount += 1;
    }
  }
  // This month a few customers pay in advance; the advance goes on their next bill.
  for (const [index, customer] of customers.entries()) {
    const paidOn = addDays(currentMonth, 9 + index);
    if (index % 5 !== 0 || paidOn > yesterday) continue;
    await payments.create({ customer_id: customer.id, amount: 500, paid_on: paidOn, mode: "upi", note: "Advance" }, owner, audit);
    paymentCount += 1;
  }
  summary.push(`${billCount} bills and ${paymentCount} payments`);

  // Farm expenses each month (never after yesterday).
  const expenseRows: [string, string, number, number | null, PaymentMode, string][] = [];
  for (let first = demoStart; first <= currentMonth; first = nextMonthStart(first)) {
    const on = (day: number) => addDays(first, day - 1);
    for (const day of [2, 9, 16, 23]) expenseRows.push([on(day), "feed", 4200 + Math.round(random() * 6) * 100, null, "cash", "Cattle feed bags"]);
    expenseRows.push([on(5), "electricity", 2100 + Math.round(random() * 5) * 100, null, "upi", "Power bill"]);
    expenseRows.push([on(12), "vet", 800, 1 + Math.floor(random() * 3), "cash", "Vet visit"]);
    expenseRows.push([on(18), "medicine", 450 + Math.round(random() * 4) * 50, 1 + Math.floor(random() * 3), "cash", "Medicines"]);
    expenseRows.push([on(20), "transport", 600, null, "cash", "Tempo for feed"]);
    if (random() < 0.6) expenseRows.push([on(25), "maintenance", 1500, null, "bank", "Shed repair"]);
  }
  const expenses = expenseRows.filter(([date]) => date <= yesterday);
  for (const [date, category, amount, cowId, mode, note] of expenses) {
    await query(
      "INSERT INTO expenses (expense_date, category, amount, cow_id, mode, note, recorded_by) VALUES ($1, $2, $3, (SELECT id FROM cows WHERE id = $4), $5, $6, $7)",
      [date, category, amount, cowId, mode, note, accountant],
    );
  }
  summary.push(`${expenses.length} expenses`);

  // Salaries for each finished month that has none yet, paid early the next month.
  let salaries = 0;
  for (let first = demoStart; first < currentMonth; first = nextMonthStart(first)) {
    const paidOn = addDays(endOfMonth(first), 3);
    if (paidOn > yesterday) continue;
    const added = await query<{ id: number }>(
      `INSERT INTO employee_payments (employee_id, amount, type, for_month, paid_on, mode, note)
       SELECT e.id, e.monthly_salary, 'salary', $1::date, $2::date, 'bank', 'Monthly salary' FROM employees e
       WHERE e.role <> 'owner' AND e.monthly_salary > 0 AND e.joining_date <= $1::date AND e.is_active
         AND NOT EXISTS (SELECT 1 FROM employee_payments p WHERE p.employee_id = e.id AND p.for_month = $1::date AND p.type = 'salary')
       RETURNING id`,
      [first, paidOn],
    );
    salaries += added.length;
  }
  summary.push(`${salaries} salary payments`);

  // Missing attendance and milk records (the base seed has fixed dates), then milk stock for every day.
  const attendance = await query<{ id: number }>(
    `INSERT INTO employee_attendance (employee_id, attendance_date, status)
     SELECT e.id, d::date, CASE WHEN (e.id * 7 + extract(doy FROM d)::int) % 29 = 0 THEN 'absent'
                               WHEN (e.id * 5 + extract(doy FROM d)::int) % 23 = 0 THEN 'leave'
                               WHEN (e.id * 3 + extract(doy FROM d)::int) % 31 = 0 THEN 'half_day' ELSE 'present' END
     FROM employees e CROSS JOIN generate_series($1::date, $2::date, interval '1 day') d
     WHERE e.role <> 'owner' AND e.is_active AND e.joining_date <= d::date
     ON CONFLICT (employee_id, attendance_date) DO NOTHING RETURNING id`,
    [demoStart, yesterday],
  );
  const milk = await query<{ id: number }>(
    `INSERT INTO daily_milk_records (cow_id, record_date, session, quantity_liters, no_milk_reason, recorded_by)
     SELECT c.id, d::date, s.session,
       CASE WHEN c.status = 'dry' THEN 0 ELSE round((CASE s.session WHEN 'morning' THEN 7.5 ELSE 6.4 END + ((c.id * 13 + extract(doy FROM d)::int) % 9) * 0.25)::numeric, 3) END,
       CASE WHEN c.status = 'dry' THEN 'Dry period' END, $3
     FROM cows c CROSS JOIN generate_series($1::date, $2::date, interval '1 day') d CROSS JOIN (VALUES ('morning'), ('evening')) s(session)
     WHERE c.status IN ('active', 'dry') AND c.purchase_date <= d::date
     ON CONFLICT (cow_id, record_date, session) DO NOTHING RETURNING id`,
    [demoStart, yesterday, supervisor],
  );
  const stock = await query<{ id: number }>(
    `WITH produced AS (SELECT record_date AS day, session, sum(quantity_liters) AS litres FROM daily_milk_records WHERE record_date BETWEEN $1 AND $2 GROUP BY 1, 2),
     sold AS (SELECT entry_date AS day, session, sum(milk_quantity) AS litres FROM daily_entries WHERE status = 'present' AND entry_date BETWEEN $1 AND $2 GROUP BY 1, 2)
     INSERT INTO daily_stock (stock_date, session, milk_produced, milk_sold, milk_wasted, recorded_by)
     SELECT p.day, p.session, p.litres, COALESCE(s.litres, 0),
       LEAST(GREATEST(p.litres - COALESCE(s.litres, 0), 0), round((0.2 + (extract(doy FROM p.day)::int % 7) * 0.1)::numeric, 3)), $3
     FROM produced p LEFT JOIN sold s ON s.day = p.day AND s.session = p.session
     ON CONFLICT (stock_date, session) DO NOTHING RETURNING id`,
    [demoStart, yesterday, supervisor],
  );
  summary.push(`${attendance.length} attendance marks, ${milk.length} milk records and ${stock.length} stock sessions filled in`);
  return { added: true, summary };
}
