# Milk Business

A web app for running a small dairy: customers and their milk plans, the morning and evening register, home deliveries, bills and payments with WhatsApp messages, cows, milking, health and feed, milk stock, staff attendance and payroll, expenses, a dashboard and downloadable reports.

It is built for people who are busy and not "computer people". Every screen has big buttons, plain words, today and the current session already filled in, and as few taps as possible.

- **Backend:** Node.js, Express 5, PostgreSQL 16, TypeScript, Zod
- **Frontend:** React 19, React Router, TanStack Query, Vite
- **Shared:** one package of Zod schemas, roles and permissions used by both sides

## Quick start

You need **Node.js 22.22 or newer** and **Docker** (for PostgreSQL). If you already run PostgreSQL 16, you can skip Docker and set `DATABASE_URL` yourself.

```bash
npm run db:up        # start PostgreSQL in Docker (milk / milk on port 5432)
npm run setup        # install, create .env files with fresh secrets, create the database, migrate, seed
npm run dev          # API on http://localhost:5000, app on http://localhost:5173
```

Open http://localhost:5173 and sign in with one of the development logins:

| Role | Email | Password |
| --- | --- | --- |
| Owner | vikram.owner@example.test | Owner@123 |
| Manager | manager@example.test | Manager@123 |
| Accountant | pooja.accounts@example.test | Accounts@123 |
| Supervisor | suresh.supervisor@example.test | Super@123 |
| Milker | mohan.milker@example.test | Milker@123 |
| Delivery boy | ravi.delivery@example.test | Delivery@123 |
| Vet | kavita.vet@example.test | Vet@123 |

These logins exist only in seeded development data. Change or remove them before real use.

### Sample data for the dashboard and reports

```bash
npm run db:seed:demo
```

This adds three months of realistic activity: 16 customers with daily milk, bills, payments (some part-paid or unpaid), expenses, salaries, attendance and milk stock. It only adds data and never deletes anything. Running it again does nothing. Today is left empty on purpose, so the home screen shows real "needs doing" alerts.

## Everyday commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs shared (watch), API (auto-restart) and app (hot reload) together |
| `npm run verify` | Lint, type-check every package, run the API tests, build the app. Must pass before a change is done |
| `npm test` | API tests only (uses the separate `milk_business_test` database, created automatically) |
| `npm run db:migrate` | Applies new database migrations |
| `npm run db:seed` | Adds the base seed to an empty database (skips if data exists) |
| `npm run db:seed:demo` | Adds three months of demo activity (see above) |
| `npm run db:reset` | **Deletes everything** in the development database and starts again (refuses in production) |
| `npm run docs:endpoints` | Regenerates `docs/ENDPOINTS.md` from the live router |
| `npm run build` / `npm start` | Production build, then one process serving the API and the app |

## What each role can do

| Role | Main screens |
| --- | --- |
| Owner | Everything, including staff logins and the activity log |
| Manager | Everything except staff logins, the activity log and paying staff |
| Accountant | Bills, payments, WhatsApp, expenses, payroll, money reports, read-only farm and staff |
| Supervisor | Register, deliveries, milking, cows, feed, stock, attendance, farm reports (no money figures) |
| Milker | Milking (their own records) |
| Delivery boy | Today's deliveries and the money they collect |
| Vet | Cows and health checks |
| Helper | No login (attendance and pay only) |

The full permission matrix is in `shared/src/permissions.ts`. The server checks every request against it, and the app hides what a role cannot use.

## Project layout

```
shared/     Zod schemas, enums, roles and permissions (built to shared/dist)
backend/    Express API: src/modules/<area> (routes, services), src/db (pool, migrations, seed), src/kernel (route builder, money, dates)
frontend/   React app: src/features/<area> (pages, components, api), src/components/ui (shared UI), src/styles/tokens.css (theme)
docs/       ENDPOINTS.md (every endpoint and who may call it), DECISIONS.md (every judgment call and why)
```

## Configuration

`npm run setup` creates `backend/.env` from `backend/.env.example` with new random secrets. The settings you are most likely to change:

| Setting | Meaning |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection |
| `BUSINESS_NAME`, `BUSINESS_ADDRESS`, `BUSINESS_PHONE` | Printed on bills, receipts and report PDFs |
| `BUSINESS_TZ` | The business time zone (default `Asia/Kolkata`); decides what "today" means |
| `BILL_DUE_DAYS` | Days after a bill's end date that payment is due |
| `APP_BASE_URL`, `CORS_ORIGINS` | Where the app is served from (password reset links, allowed origins) |
| `WHATSAPP_PROVIDER` | `mock` (no keys needed; messages are marked delivered after a short delay) or `meta` (WhatsApp Cloud API) |
| `DB_STATEMENT_TIMEOUT_MS` | Longest one database query may run (default 30 s; migrations are exempt) |
| `API_RATE_LIMIT_PER_MINUTE` | Requests per minute per device across the API (default 600; sign-in has stricter limits) |

### WhatsApp (Meta Cloud API)

1. Set `WHATSAPP_PROVIDER=meta`, `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` and `WHATSAPP_APP_SECRET`.
2. Create approved templates named as in `WHATSAPP_TEMPLATE_BILL`, `WHATSAPP_TEMPLATE_REMINDER` and `WHATSAPP_TEMPLATE_RECEIPT`.
3. Point the webhook at `https://<your-domain>/api/v1/webhooks/whatsapp` with `WHATSAPP_VERIFY_TOKEN` as the verify token. Delivery and read receipts then update each message's status. Every webhook call must carry a valid signature.

## Running in production

```bash
npm ci
npm run build                 # shared, API and app
npm run db:migrate            # on every deploy; safe to run repeatedly
npm start                     # one process on PORT: the API at /api/v1 and the app at /
```

- Put it behind HTTPS (for example nginx or Caddy). Refresh cookies are `Secure` in production, and the app trusts one proxy hop for client IPs.
- Set `NODE_ENV=production`, a real `DATABASE_URL`, and `APP_BASE_URL` and `CORS_ORIGINS` set to your domain.
- Health checks: `GET /api/v1/health` (process up) and `GET /api/v1/ready` (database reachable and all migrations applied; returns 503 otherwise).
- Back up the database daily, for example `pg_dump -Fc milk_business > milk-$(date +%F).dump`, and keep copies off the server.
- Logs are JSON lines (pino) with a request id. The same id is sent back as `X-Request-Id`, so a user's error can be matched to a log line.

### Deploying to Render

`render.yaml` sets up a free Postgres database and one web service in Singapore, linked together, with the secrets generated for you.

1. Push this repository to GitHub.
2. In Render: **New > Blueprint**, pick the repository, then **Apply**.
3. Open the site's `onrender.com` link when the first deploy finishes. Sign in as `vikram.owner@example.test` / `Owner@123` and change the password.

Each start applies new migrations, then loads the sample data and logins if they are not there yet, so it is a demo site. On the free plan the site sleeps after 15 minutes without visits, and Render deletes the database 30 days after it is created unless you upgrade it.

## Built-in safety

- **No double saves.** Every save from the app carries an `Idempotency-Key`. If the network drops and the request is retried, the server returns the first answer instead of recording a second payment, bill or entry. Keys are kept for 24 hours.
- **Money is never silently changed.** Payments are reversed, never deleted. Bills are cancelled with a reason. Corrections and deletions are recorded in the **Activity log** (owner only) with the values before and after.
- **Sign-in protection.** Passwords are hashed with Argon2id. Access tokens last 15 minutes and live only in memory. Refresh tokens rotate, and reuse of an old one signs that person out everywhere. Sign-in and password reset are rate-limited.
- **Limits.** Request bodies are capped at 1 MB, slow requests time out, every query has a time limit, and expired tokens and keys are cleaned up every six hours.
- **Money and dates are exact.** Amounts use decimal arithmetic (never floating point) and the database's NUMERIC type. Dates are calendar days in the business time zone.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `Invalid environment configuration` on start | Run `npm run setup`, or copy `backend/.env.example` to `backend/.env` and fill in the secrets |
| `ECONNREFUSED 5432` | PostgreSQL is not running: `npm run db:up` |
| `/api/v1/ready` says the database needs updating | `npm run db:migrate` |
| Port 5000 or 5173 is busy | Another copy is running; stop it, or change `PORT` and `VITE_API_PROXY_TARGET` |
| Forgot a password in development | Use "Forgot password"; the reset link is printed in the API log (`PASSWORD_RESET_DELIVERY=log`) |
| A phone on the same Wi-Fi cannot open the app | Run the app with `npm run dev -w @milk/frontend -- --host` and open `http://<computer-ip>:5173` |

More detail: [docs/ENDPOINTS.md](docs/ENDPOINTS.md) lists every endpoint and who may call it, and [docs/DECISIONS.md](docs/DECISIONS.md) records each design decision and why it was made.
