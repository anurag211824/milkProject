# Decisions

One line per judgment call: decision — reason.

- Node engine is `>=22.22.0` (not 20+) — the latest stable React Router 8 requires Node 22.22+ and Vitest 5 requires 22.12+.
- TypeScript is pinned to `~6.0.3` (not 7.x) — typescript-eslint 8 supports TypeScript `<6.1`; ESLint with type info must pass.
- The SQL Server setup file was not available; the seed is written from Appendix A's seed notes (same people, roles, logins and the documented facts: bill 1 carries a 50 opening balance and a 3 × 5 = 15 delivery charge, due 7 days after the period, an 850 health cost mirrored as a medicine expense) — if `docs/MilkBusinessDB_Setup.sql` is added later, the seed can be aligned to its exact rows.
- Seed employee ids: 1 owner Vikram, 2 supervisor Suresh, 3 accountant Pooja, 4 delivery boy Ravi, 5 milker Mohan, 6 vet Kavita, 7 helper Ramesh (no login), 8 dev-only manager — matches the API examples (`received_by: 2`, `recorded_by: 2`).
- `.env` loading uses Node's built-in `util.parseEnv` and never overrides variables already set — no dotenv dependency, and tests can point at the test database.
- NUMERIC values stay strings from `pg` and are parsed at the repository boundary; DATE (OID 1082) stays `YYYY-MM-DD`; BIGINT (OID 20, only used for counts/ids) is parsed to a JS number.
- `db:seed` skips when employees already exist — seeding twice must not duplicate or fail.
- `db:seed:demo` will be added together with the services it runs through (Phase 6) — it must use real services, which do not exist in Phase 0.
- UX priority from the owner: screens must be very easy and need little effort — big clear actions, plain words, defaults pre-filled (today, current session, plan quantity), fewest taps possible.

## Phase 1: Foundation

- Routes use a builder, `defineRoute(method, path, access).params(s).query(s).body(s).handle(fn)`, instead of one object with optional schemas — handlers get fully typed params/query/body/user with zero casts; the thin handlers are the controllers, so modules have no separate `.controller.ts`.
- `mountRoutes` sorts static segments before `:param` segments automatically — `/bills/outstanding` can never be swallowed by `/bills/:id`, whatever order a module declares them in.
- Bad URL params are 400; bad query or body values are 422 with `errors: [{ path, message }]`; unknown keys are rejected (`.strict()`).
- Staff login management (`GET /users`, `PATCH /users/:id/access`) is owner-only, following the prompt's matrix (the PDF says "owner/manager").
- Removing login access clears `password_hash` and revokes every refresh token (no extra column needed); giving access needs an email and, if none is stored, a password; helpers can never get a login; the owner cannot remove their own login.
- Migration `0003_refresh_rotation.sql` adds `refresh_tokens.replaced_by` — only reuse of a *rotated* token signs the user out everywhere; tokens revoked by logout or a password change are just rejected (otherwise an old device could sign out the one that just changed the password).
- Changing your own password keeps the current session and signs out other devices; a password reset or an owner-set password signs the employee out everywhere.
- New passwords need 8+ characters with a letter and a number. The seeded dev passwords (for example `Vet@123`) are shorter and keep working until changed.
- A correct password on an inactive or access-removed account gets "This account cannot sign in. Please contact the owner." — wrong password and unknown email get the same generic message.
- Rate limits: login 10 per 15 min per IP+email, password reset 5 per 15 min, refresh 30 per minute; multiplied by 100 under NODE_ENV=test so the suite can sign in freely.
- The frontend serialises token refreshes across browser tabs with the Web Locks API, so two tabs never present the same rotating cookie.
- `/health` and `/ready` are public; `/meta/*` needs sign-in.
- Audit rows are written for password changes, password resets and login-access changes (password hashes are scrubbed from audit data).
- `npm start` runs `dist/start.js`, which forces NODE_ENV=production (static frontend, Secure cookies, JSON logs) regardless of `.env`.
- UX: the sign-in page remembers the last email on that device (never the password); passwords have a Show button; the owner gets an easy-to-say generated password (for example `Tulsi4821`) when giving a login; the session (morning/evening) is pre-selected by time — before 2 p.m. India time is morning.
- Lint: the `no-unsafe-*` rules are off only in `*.test.ts` (supertest bodies are untyped); `only-throw-error` allows `Response` because React Router loaders throw `redirect()`.

## Phase 2: Customer operations (+ profile activity grids)

- Owner request: clicking any staff member or customer opens a full profile with a GitHub-style activity grid (12 months). Staff: attendance (present / half day / leave / absent). Customers: litres taken per day, absent days in red. Staff also see their own grid in My account.
- To power staff profiles, three Phase 5 read endpoints were pulled forward: `GET /employees/:id`, `GET /employees/:id/attendance`, `GET /employees/role/:role` (the last one feeds the "who delivered" picker). Everyone may read their own profile and attendance; others need `employees:read` (full), `employees:read-basic` (name, phone, role) or `attendance:read`.
- The base seed now includes six months (1 Jun – 29 Nov 2026) of deterministic attendance for every working employee, so profiles show real history; the original 23–25 Nov rows keep their ids and statuses.
- Dark theme is blue-black (GitHub-dark-like) at the owner's request: primary actions turn blue in dark mode; green is reserved for success (paid, present, delivered) via new `--color-success*` tokens.
- `GET /daily-entries/register?date&session` is an extension endpoint (listed in ENDPOINTS.md): everyone expected that session plus their entry, so the register is one request instead of merging paginated lists.
- The register assumes everyone took their usual milk; staff change only exceptions (Absent, other litres, or "Not yet" to skip) and press one Save — this is the lowest-effort path for a normal day. The bulk save is all-or-nothing and maps per-row errors back onto rows.
- Daily entries cannot be in the future. Inactive customers and days without a covering plan are rejected (409). Editing an entry keeps its captured rate unless a new rate is sent; switching to absent or to pickup clears delivery marks; switching to home delivery clears pickup marks.
- Audit rows are written for entry edits, mark-absent and deletes (not for every create: that would double the table for routine work).
- Plans with milk entries cannot be edited (history stays true); "Change plan" creates a new plan from a date and ends the old one the day before (`close_previous`). Ending a plan is blocked while entries exist after the chosen end date, so every entry is always covered by a plan. Pickup plans always have a 0 delivery charge.
- `POST /customers` accepts an optional first `plan` saved in the same transaction ("Add customer" is one screen).
- Customer ledger: charges post when a bill is generated (milk + delivery); only the first bill's previous balance is posted (opening carry-forward), later ones are already in the ledger; payments exclude reversed ones; unbilled milk is shown separately, not in the balance.
- A bill is "superseded" when a later non-cancelled bill of the same customer starts after it ends; "overdue" requires not superseded, due date passed, unpaid or partial.
- Deliveries: delivery boys see pending home deliveries plus their own completed ones (there is no route-assignment table); completing as a delivery boy always records themselves; supervisors must pick an active delivery boy (remembered on the device). Pickup confirmation needs `deliveries:write`. Completing a billed entry is blocked.
- The deliveries worklist refreshes every minute and uses optimistic updates with rollback.
- Frontend vendor code is split into long-cached chunks (react, data, icons) with Rolldown `codeSplitting` groups.

## Phase 3: Money

- Bills must follow each other: a new bill starts after the customer's latest non-cancelled bill ends (409 otherwise). This also blocks overlaps and keeps "previous balance" and "superseded" consistent. Bills can only cover days that have already happened.
- `POST /bills/preview` accepts optional dates: the period defaults to the day after the last bill (or the first unbilled entry) through the end of that month, capped at today. `generate` always needs explicit dates (the wizard sends the previewed ones).
- Generate refuses periods without any present entry (422). Absent entries in the period are attached so they lock.
- Bill numbers are per month of generation (business time zone), `MILK-YYYY-MM-NNN`, serialised with `pg_advisory_xact_lock(hashtext(prefix))`.
- Advances (payments with no bill) are applied to the customer's next bill when it is generated: whole payments, oldest first, while they fit inside the new total. Migration `0004_money.sql` adds `payments.auto_applied` so cancelling that bill turns them back into advances. This keeps "previous balance" correct when money is collected without a bill (for example by a delivery boy).
- Cancel (owner/manager) is blocked while the bill has its own (non-auto-applied, non-reversed) payments, and while a later bill carried its balance forward ("cancel that bill first").
- Payments: against a bill, at most the amount still due (422; extra money is an advance); never to a cancelled (409) or superseded bill (409). A payment on a superseded bill can no longer be reversed (its balance is already inside a newer bill).
- Delivery boys (`payments:own`) record money as themselves only and see only their own collections; they cannot see bills, so their payments are advances that the next bill uses.
- Migration `0004_money.sql` adds `message_logs.payment_id` so a failed payment receipt can be retried; `0005` re-creates the `effective_payments` view because `SELECT p.*` views do not pick up new columns.
- WhatsApp: the provider interface has `send()` plus an optional `afterSent()` hook. The mock "delivers" from `afterSent` (after the send is recorded, so the update is never lost) through the same status update the webhook uses. Template names and language come from env (`WHATSAPP_TEMPLATE_*`), with plain-text equivalents for logs.
- Status only moves forward (pending → sent → delivered → read); "failed" is accepted only before delivery; webhook replays and out-of-order updates change nothing. Webhook POST requires a valid `X-Hub-Signature-256` (the raw body is kept only for `/api/v1/webhooks/*`); without `WHATSAPP_APP_SECRET` every POST is rejected.
- Retry re-sends on the same message row (status back to pending, new provider id).
- Reminders are serialised per bill with an advisory lock so two quick taps cannot both pass the cooldown check.
- PDFs use the built-in Helvetica font, which has no rupee sign, so amounts print as "Rs. 1,234.00". Business name/address/phone come from `BUSINESS_NAME`, `BUSINESS_ADDRESS`, `BUSINESS_PHONE`.
- `/bills/summary` counts bills by their generation date; "billed" is new charges only (without carried balances); "outstanding now" and "overdue now" cover open bills that are still the customer's latest.
- Frontend: the PDF is fetched with the access token and opened as a blob URL (a plain link would have no token). Payment recording is one shared dialog (bill page, customer profile, payments page, delivery card) that picks the latest open bill and pre-fills the amount due; "Send a receipt on WhatsApp" is ticked by default for people allowed to send messages.

## Phase 4: Dairy

- Every cow has a profile with the same GitHub-style 12-month grid (litres per day; dry days blue, no-milk days red), following the owner's request that every person-like list opens a profile with history.
- Cow status: active and dry switch freely; sold and dead are final (409 on any change). Cows are never deleted, so sold and dead cows stay in rankings and reports for their past months.
- No new milk or feed records for sold or dead cows (409). Health records are still allowed (a last check before sale or death).
- `GET /milk-records/sheet?date&session` is an extension endpoint: cows on the farm plus any already recorded, each pre-filled with that cow's last litres for the session (dry cows: no milk, "Dry period"). One request for the milking grid; milkers may use it.
- Milkers (`milk-records:own`) create records as themselves, see only their own, and may correct only their own records of today; deleting needs `milk-records:write` (supervisor and above) and is audited.
- Health: the vet on a record must be an employee with the vet role (422 otherwise); a vet recording a check is the vet by default. "Sick now" and "checkups due" use each cow's latest check only; a checkup is "late" when its date passed with no newer check. Upcoming checkups default to the next 14 days and include late ones.
- Feed: a missing cow means whole-herd feed. Feed costs are informational; money spent is recorded in Expenses (the P&L source), as the build prompt requires.
- Daily stock: produced and sold are optional on create and filled from milk records and present daily entries. Reconciliation (default last 7 days, max 3 months) flags: no stock saved, produced differs, sold differs, more out than in. It never overwrites; `PATCH /daily-stock/:id` with `use_recorded_figures: true` is the explicit fix.
- Base seed now includes six months (1 Jun – 29 Nov 2026) of deterministic milk records per cow (Nandini dry from October, Shyama sold mid-August), inserted with generated ids and ON CONFLICT DO NOTHING so it can be added to an existing database safely.
- The sidebar groups screens (Today, Customers & money, Farm, Team) so the growing menu stays easy to scan.

## Phase 5: Staff & costs

- Staff management: only the owner may add, edit or change the status of owners and managers; you cannot change your own job or mark yourself as left; the last active owner cannot leave. Changing someone to helper removes their login and signs them out. Phone and email must be unique (409 with the field named).
- Leaving keeps every record. It sets `is_active = false` and `leaving_date` (default today, not before joining) and revokes all refresh tokens. Rejoining clears the leaving date; sign-in stays off until it is turned on again under Staff logins.
- `GET /employees` shows this month's attendance rate per person. Supervisors (`employees:read-basic`) get name, phone, role and rate only.
- Attendance: the owner is not tracked. The day sheet lists everyone employed that day (joined on or before it, not left before it). Marks are refused for future days, for days outside employment (422) and when the day is already marked (409; use PATCH to correct, which is audited). Bulk marking is all or nothing and lists every bad row as `records.<i>.<field>`.
- Attendance rate = (present + leave + ½ × half day) ÷ marked days. Paid leave counts as worked. Unmarked days are shown separately ("not marked") and do not lower the rate.
- Payroll uses calendar-day prorating: earned = monthly salary × paid days ÷ days in the month, where present and paid leave count 1, half day 0.5, absent and unmarked 0. Pending = earned − salary paid − advances for that month; bonuses are extra and never deducted. A negative pending means the advance is more than earned so far. The calculator is a pure module with unit tests.
- Staff payments are stored with `for_month` as the 1st of the month. A payment may be for this month or earlier (not before the person joined); the payment date cannot be in the future. Managers can read payroll but only the owner and accountant can pay (matrix 4.6). Anyone can read their own pay and attendance.
- Expenses refuse notes that mention salary, wages or payroll (422 "Record salary in Payroll") so staff pay is never counted twice. `recorded_by` is always the signed-in user. Expenses can be deleted (entered by mistake); create, update and delete are audited.
- Expense summaries: daily (default the last 30 days, every day listed even when 0), monthly (total, by category, by day) and by category (default this month to date). Ranges are limited to one year.
- Frontend: the attendance sheet saves each tap immediately (optimistic, rolled back with a toast if the server refuses) and offers "Mark everyone else present" in one tap. The Pay dialog fills in the salary still due. Expenses start with big category buttons; the cow picker appears only for feed, medicine and vet costs.

## Phase 6: Dashboard, reports, exports

- Dashboard access: operational cards (`summary`, `today`, `milk-production`, `milk-sales`, `cow-summary`, `employee-summary`) need `dashboard:read`; money cards (`sales`, `collections`, `outstanding`, `expenses`) need `reports:financial`. Every role holding `reports:financial` also holds `dashboard:read`. `/dashboard/summary` returns `null` for its money parts when the viewer lacks `reports:financial`, so one call serves every dashboard role.
- `/dashboard/today` lists alerts only for screens the viewer may open (register, milking, deliveries, attendance, cow health, overdue bills; the "yesterday's stock is not saved" alert was later removed because stock now fills itself in). Session alerts start after fixed business-time hours (evening register 15:00; milking 10:00/20:00; deliveries 11:00/21:00).
- Dashboard charts default to the last 30 days ending today and list every day (0 when nothing happened); totals default to this month to date. Ranges are limited to one year.
- "Sales" means the value of milk given to customers from the daily register (litres × the rate on that day) by date, billed or not, so sales show up before bills are made. Delivery charges are counted in profit and loss: one charge per day with a completed home delivery, at the rate of the plan covering that day (the same rule bills use).
- Profit and loss = (milk sales + delivery charges earned) − (expenses by expense date + staff pay by the day it was paid), month by month. Money actually received is shown alongside for comparison. Feed and health costs written on records are informational (expenses are the money spent), so they are never added twice.
- Outstanding = open bills that are still each customer's latest (a carried balance is counted once, on the newer bill). Unused advances are not subtracted. Ageing buckets: not due, 1-30, 31-60 and over 60 days late.
- Every report returns one shape: `title`, `subtitle`, period, `basis` (how it is calculated), `summary` (labelled totals with a format), `columns` (key, label, format, optional profile link) and `rows`. One screen renders all 17 reports, and `/reports/export` turns any of them into CSV or PDF, so the download always matches the screen.
- Report access: the money reports and payroll need `reports:financial`; farm, attendance and staff-work reports accept either report permission. Staff work hides "money received" from viewers without `reports:financial`.
- Report periods: `range` reports take startDate/endDate (default this month to today; `?month=` picks a whole month); payroll and attendance take `?month=`; outstanding is as of today. The customer account report needs `customer_id` (422 otherwise).
- CSV is UTF-8 with a byte-order mark (Excel opens it correctly), plain numbers and YYYY-MM-DD dates. Text starting with `= + - @` is prefixed with `'` so a spreadsheet never runs it as a formula. PDF is A4 (landscape over 6 columns) with "Rs." for money (the built-in PDF fonts have no rupee sign).
- `npm run db:seed:demo` adds three months (two finished months plus this month to yesterday) of activity on top of the base seed: 16 customers with plans and daily entries, bills for finished months made with the real billing code (back-dated to the 1st of the next month), payments with some part-paid and unpaid bills carried forward, advances, expenses, missing salaries, attendance, milk records and stock. It is additive, never deletes, and does nothing if the demo customers (WhatsApp 9000000101-116) already exist. It leaves today empty so the home screen shows real "needs doing" alerts.
- Home screen: people with `dashboard:read` see alerts, today's numbers, 30-day charts (single series, so no legend; a hidden table gives screen readers the numbers), this month and herd/staff cards above their task tiles. Everyone else keeps the task tiles.

## Phase 7: Hardening

- Look (owner request): light mode uses a cool blue palette (blue actions, blue-grey surfaces) instead of green; green remains only for success states and the attendance grid. Cards, panels, tables and bars have no visible box border (a transparent border keeps the space, so hover outlines and coloured status stripes still work); form inputs and choice buttons keep their edges so it stays clear where to type or tap.
- Fixed: a save bar's "grey out every span" rule also greyed the button label inside it ("Save 3" was unreadable). Bar and card text rules now target only their own text (`p span`, `> span`).
- Idempotency: every signed-in POST honours an `Idempotency-Key` header (8-100 characters), scoped per user. The first request's success response is kept for 24 hours and replayed for retries (`Idempotent-Replayed: true`). The same key with a different request is 422; a retry while the first is still running is 409; failures are not kept, so a corrected request can reuse the key. The app sends a fresh key with every POST, and the 401-refresh retry reuses it. Trade-off: the response is stored just after the change commits (not in the same transaction), so a crash in that instant leaves the key "still saving" until it expires. It never causes a double save.
- Activity log (extension endpoints `GET /audit-logs`, `/audit-logs/filters`, `/audit-logs/:id`, owner only): filters by what, who, and business-time dates; the screen shows plain-language actions ("Expense deleted") and a before/after table of the fields that changed.
- Limits: a general API rate limit (600 requests per minute per IP, configurable; sign-in limits stay stricter), a 30-second statement timeout on every query (configurable, migrations exempt), a 10-second wait for a database connection, HTTP header/request timeouts, and a 10-second cap on graceful shutdown.
- Clean-up every six hours (and at start): refresh tokens expired over 7 days ago, reset tokens expired over a day ago, and idempotency keys older than 24 hours. Business data is never deleted.
- Migration `0006_hardening.sql` adds indexes only (payments by date and receiver, staff pay by date, attendance by date, deliveries and milk records by person, bills by generation time, activity log by person and action, and expiry columns for the clean-up).
- `GET /ready` now returns 503 with the pending migration names when the database has not been migrated, so a deploy that forgot `db:migrate` is caught by the health check.
- README covers setup, development logins, demo data, commands, roles, configuration, WhatsApp, production deployment, backups, the safety features and troubleshooting.

## After launch: look, search and pages

- Plain boxes (owner request): no coloured stripes on any edge of a card or row (register, milking, deliveries, attendance, alerts, pending salary, stock cards), and no divider lines in the stat strip. Every state the stripe used to show is also in words, a chip, a pressed button or an icon; the stock card now says "Not saved yet" because the stripe was its only sign. Kept: the blue hover outline, the red outline on a row whose save failed, and the coloured progress bars on the New bill steps.
- Buttons take `iconEnd` for a trailing icon ("Next >"). The reset makes every `svg` a block, so an icon placed inside the label wrapped onto its own line.
- Day sheets (register, milking, deliveries, attendance) load the whole day in one call because "Save N" saves every row at once. They get search and pages in the browser (25 a page) instead of server paging, so drafts on other pages and hidden by a search are kept and still saved. Search matches every word anywhere in name, phone and address (cows: name and breed; staff: name and job); "+91" and dashes in phone numbers are ignored. When a bulk save fails, the alert names the rows with problems, since they may be on another page.
- The register row now carries the customer's `whatsapp_no` (shown under the address) so it can be searched.
- Lists that silently stopped at 100 or 50 rows now use real server pages: cows (24 a page), staff (25), payroll payments for the month (25), a person's pay (20) and deliveries (25), a cow's health and feed records (20). The cow dropdown still asks for the server's largest page (100 cows on the farm).
- Reports show 50 rows a page on screen; the totals and the CSV/PDF downloads always cover the whole report.
- The page bar is hidden when everything fits on one page.
- Milk stock fills itself in (owner request). Every save, correction or deletion of a milk record or a register entry recalculates that date and session's stock in the same transaction: milked = the cows' milk records, given to customers = present entries. Wasted litres and the note are kept, since only people know those. A stock row is created the first time there is milk to show and is kept afterwards (at 0 if everything is removed). A per-session transaction lock (`pg_advisory_xact_lock`) queues people saving the same session at once, and the totals are read after the lock, so no one's litres are lost (a test with three parallel saves fails without the lock). The automatic recalculation is not written to the activity log because it only mirrors records that are; a person saving wasted milk still is.
- Produced and sold can still be set by hand through `PATCH /daily-stock/:id` (the API reference allows it), but the next change to that session's records puts them back to the record totals. Stock saved before this change keeps its figures until its records change; the stock card says "Needs a check" with "Use the records" for those.
- The stock page refreshes itself every 30 seconds (and when the window gets focus), so saves made on another phone show up without reloading. A milking or register save on this device refreshes the stock and the home screen straight away. The card's button now only appears when there is something to save ("Save wasted milk", or "Use the records"); if milking filled the session in a moment before someone saves wasted milk, the save quietly updates that row instead of failing.

## After launch: first run

- Owner request: a brand-new install opens on **Set up your farm** instead of the sign-in screen. The first person makes the owner account (name, mobile, email, password), is signed in at once and lands on the home screen. It is one farm per install (the app has no farm or tenant column anywhere), so this is a first-run screen, not open sign-up: `GET /auth/setup` says whether an owner is still needed and `POST /auth/setup` is refused (409) as soon as any owner exists, active or not.
- Two people filling the form at the same moment: a transaction lock (`pg_advisory_xact_lock`) makes the second wait, then see the owner the first one made and get the 409. A test sends two at once and expects exactly one owner.
- The owner's joining date is today and their salary 0 (owners are not paid through payroll). The setup is written to the activity log as `auth.setup.owner`, with the new owner as the actor. The endpoint has its own rate limit (10 tries per 15 minutes per device).
- Sign-in sends visitors to the setup screen while it is open; the setup screen sends them back to sign-in once it is closed. If the server cannot be reached, the sign-in screen shows as usual.
- The business name, address and phone on bills still come from `.env` (`BUSINESS_NAME` and friends); the setup screen does not ask for them.
- The home screen shows the owner a **Set up your farm** checklist (customers, cows, staff, staff logins) from `GET /dashboard/getting-started` (owner only). Each step links to its add form (`/customers/new`, `/cows?add=1`, `/staff?add=1`, `/users`) until done, then to its list with a count. "Give staff a login" waits until there is staff. The card goes away when all four are done, or for good on that device with **Hide**, for farms that will never need some step.
- `npm run db:fresh` empties the development database without seeding, to try the first run. `db:setup` and `db:reset` still load the sample data and logins.

## Phone layout

- The floating "Enter milk" button is gone. On phones it covered the Save bar on Milking, "Mark everyone present" on Attendance, and figures on every page. The register stays one tap away as the second tab, and Home has a full-width **Enter milk** button under the greeting for anyone who can enter milk.
- Phone tabs use one-word names (`tabLabel` in `navigation.ts`: Register, Stock, Health, Activity, Logins, Account) so no label wraps. The sidebar and the More sheet keep the full names.
- Stat strips line their numbers up across a row even when one label wraps (CSS subgrid), and a stat can carry a small note under its number ("to 12 customers"). Two even columns on phones.
- Under 600px wide, choice buttons (segmented controls, Morning/Evening) split the full width, and rows of action buttons stretch to fill each row. Long emails and addresses in profile headers break rather than widen the page.
