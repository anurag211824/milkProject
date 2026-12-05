import type { SeedRow } from "./data.js";

// Herd, production, stock, staff and cost seed rows. Timestamps are India time (+05:30).
export const cows: SeedRow[] = [
  { id: 1, name: "Gauri", breed: "Gir", date_of_birth: "2020-03-15", purchase_date: "2022-01-10", purchase_price: 65000, status: "active" },
  { id: 2, name: "Lakshmi", breed: "Sahiwal", date_of_birth: "2019-08-02", purchase_date: "2021-11-20", purchase_price: 58000, status: "active" },
  { id: 3, name: "Kamdhenu", breed: "HF Cross", date_of_birth: "2021-01-25", purchase_date: "2023-02-14", purchase_price: 72000, status: "active" },
  { id: 4, name: "Nandini", breed: "Jersey", date_of_birth: "2018-06-11", purchase_date: "2020-05-05", purchase_price: 45000, status: "dry" },
  { id: 5, name: "Shyama", breed: "Desi", date_of_birth: "2016-04-01", purchase_date: "2019-03-03", purchase_price: 30000, status: "sold" },
];

const YIELDS: Readonly<Record<number, readonly [number, number]>> = { 1: [8.5, 7], 2: [6, 5.5], 3: [10, 9], 4: [0, 0] };

let milkId = 0;
export const dailyMilkRecords: SeedRow[] = ["2026-11-24", "2026-11-25"].flatMap((date) =>
  [1, 2, 3, 4].flatMap((cowId) =>
    (["morning", "evening"] as const).map((session, index) => {
      milkId += 1;
      const quantity = YIELDS[cowId]?.[index] ?? 0;
      return {
        id: milkId, cow_id: cowId, record_date: date, session, quantity_liters: quantity,
        no_milk_reason: quantity === 0 ? "Dry period" : null,
        recorded_by: cowId === 1 && session === "morning" ? 2 : 5,
        recorded_at: `${date}T${session === "morning" ? "05:45" : "17:45"}:00+05:30`,
      };
    }),
  ),
);

export const cowHealthRecords: SeedRow[] = [
  { id: 1, cow_id: 2, checked_on: "2026-11-24", health_status: "sick", problem: "Mild mastitis in rear quarter", treatment: "Intramammary antibiotic for 3 days", vet_id: 6, cost: 850, next_checkup: "2026-12-01" },
  { id: 2, cow_id: 1, checked_on: "2026-11-20", health_status: "healthy", problem: "Routine check", treatment: null, vet_id: 6, cost: null, next_checkup: "2026-12-20" },
  { id: 3, cow_id: 3, checked_on: "2026-11-15", health_status: "recovered", problem: "Minor hoof injury", treatment: "Cleaned and bandaged", vet_id: 6, cost: 300, next_checkup: null },
];

export const cowFeedRecords: SeedRow[] = [
  { id: 1, cow_id: null, feed_date: "2026-11-24", feed_type: "Green fodder", quantity_kg: 120, cost: 1800, recorded_by: 2 },
  { id: 2, cow_id: 1, feed_date: "2026-11-24", feed_type: "Cattle concentrate", quantity_kg: 4, cost: 160, recorded_by: 5 },
  { id: 3, cow_id: null, feed_date: "2026-11-25", feed_type: "Dry fodder (bhusa)", quantity_kg: 80, cost: 960, recorded_by: 2 },
];

const stock = (id: number, date: string, session: string, produced: number, sold: number, wasted: number): SeedRow => ({
  id, stock_date: date, session, milk_produced: produced, milk_sold: sold, milk_wasted: wasted,
  note: "Remaining milk sent to the cooperative collection centre", recorded_by: 2,
});

export const dailyStock: SeedRow[] = [
  stock(1, "2026-11-24", "morning", 24.5, 4.5, 0.5),
  stock(2, "2026-11-24", "evening", 21.5, 0, 0),
  stock(3, "2026-11-25", "morning", 24.5, 4.5, 0),
  stock(4, "2026-11-25", "evening", 21.5, 1.5, 0.5),
];

const pay = (id: number, employeeId: number, amount: number, type: string, month: string, paidOn: string, mode: string, note: string | null): SeedRow => ({
  id, employee_id: employeeId, amount, type, for_month: month, paid_on: paidOn, mode, note,
});

export const employeePayments: SeedRow[] = [
  pay(1, 2, 18000, "salary", "2026-10-01", "2026-11-01", "bank", "October salary"),
  pay(2, 3, 16000, "salary", "2026-10-01", "2026-11-01", "bank", "October salary"),
  pay(3, 4, 12000, "salary", "2026-10-01", "2026-11-01", "cash", "October salary"),
  pay(4, 5, 11000, "salary", "2026-10-01", "2026-11-01", "cash", "October salary"),
  pay(5, 7, 9000, "salary", "2026-10-01", "2026-11-01", "cash", "October salary"),
  pay(6, 4, 2000, "advance", "2026-11-01", "2026-11-15", "cash", "Advance against November salary"),
  pay(7, 5, 1000, "bonus", "2026-11-01", "2026-11-12", "cash", "Festival bonus"),
];

const ATTENDANCE_EXCEPTIONS: Readonly<Record<string, string>> = {
  "3|2026-11-23": "leave",
  "4|2026-11-24": "half_day",
  "7|2026-11-25": "absent",
};

let attendanceId = 0;
const recentAttendance: SeedRow[] = ["2026-11-23", "2026-11-24", "2026-11-25"].flatMap((date) =>
  [2, 3, 4, 5, 7].map((employeeId) => {
    attendanceId += 1;
    return {
      id: attendanceId, employee_id: employeeId, attendance_date: date,
      status: ATTENDANCE_EXCEPTIONS[`${employeeId}|${date}`] ?? "present", note: null,
    };
  }),
);

/** Small deterministic PRNG so the seeded history is the same on every machine. */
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

function isoDay(base: Date, offset: number): string {
  return new Date(base.getTime() + offset * 86_400_000).toISOString().slice(0, 10);
}

const HISTORY_START = new Date(Date.UTC(2026, 5, 1)); // 1 Jun 2026
const HISTORY_DAYS = 182; // through 29 Nov 2026
const NOTES: Readonly<Record<string, string>> = { leave: "Approved leave", half_day: "Left after morning milking", absent: "Did not come" };

/**
 * Six months of attendance for every working employee (owner excluded), so staff profiles
 * show a full activity grid. The 23-25 Nov rows above keep their ids and statuses.
 */
const attendanceHistory: SeedRow[] = [2, 3, 4, 5, 6, 7, 8].flatMap((employeeId) => {
  const random = seededRandom(employeeId * 7919);
  const rows: SeedRow[] = [];
  for (let offset = 0; offset < HISTORY_DAYS; offset += 1) {
    const date = isoDay(HISTORY_START, offset);
    if (recentAttendance.some((row) => row.employee_id === employeeId && row.attendance_date === date)) continue;
    const sunday = new Date(`${date}T00:00:00Z`).getUTCDay() === 0;
    const roll = random();
    // The vet visits about three days a week; everyone else works daily with some Sundays off.
    if (employeeId === 6 && roll < 0.55) continue;
    const status = sunday && roll < 0.25 ? "leave" : roll < 0.04 ? "absent" : roll < 0.09 ? "half_day" : roll < 0.13 ? "leave" : "present";
    attendanceId += 1;
    rows.push({ id: attendanceId, employee_id: employeeId, attendance_date: date, status, note: NOTES[status] ?? null });
  }
  return rows;
});

export const employeeAttendance: SeedRow[] = [...recentAttendance, ...attendanceHistory];

export const expenses: SeedRow[] = [
  { id: 1, expense_date: "2026-11-24", category: "medicine", amount: 850, cow_id: 2, mode: "cash", note: "Mastitis medicine (same cost as health record 1)", recorded_by: 3 },
  { id: 2, expense_date: "2026-11-24", category: "feed", amount: 1800, cow_id: null, mode: "cash", note: "Green fodder", recorded_by: 3 },
  { id: 3, expense_date: "2026-11-25", category: "electricity", amount: 2400, cow_id: null, mode: "upi", note: "November electricity bill", recorded_by: 3 },
  { id: 4, expense_date: "2026-11-22", category: "transport", amount: 300, cow_id: null, mode: "cash", note: "Delivery scooter fuel", recorded_by: 3 },
];
