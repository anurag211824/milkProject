import type { GettingStarted } from "@milk/shared";
import { queryOne } from "../../db/query.js";

/** Counts behind the owner's "Set up your farm" checklist. Staff means everyone except owners. */
export async function gettingStarted(): Promise<GettingStarted> {
  const row = await queryOne<GettingStarted>(
    `SELECT
       (SELECT count(*)::int FROM customers) AS customers,
       (SELECT count(*)::int FROM cows) AS cows,
       (SELECT count(*)::int FROM employees WHERE role <> 'owner') AS staff,
       (SELECT count(*)::int FROM employees
         WHERE role <> 'owner' AND is_active AND email IS NOT NULL AND password_hash IS NOT NULL) AS staff_logins`,
  );
  return row ?? { customers: 0, cows: 0, staff: 0, staff_logins: 0 };
}
