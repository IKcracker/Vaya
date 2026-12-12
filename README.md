# Vaya

Vaya is a South African mobility platform focused first on scheduled long-distance shared travel, with local on-demand rides as a second mode.

## Current architecture

- `mobile/` — Expo + React Native app with passenger and driver modes
- `web/` — Next.js landing page, Admin CRM, and REST API routes
- Database — Neon Postgres with Drizzle ORM migrations
- Backend/API — Next.js Route Handlers backed by Neon for CRM reads and mutations

## Design direction

Vaya uses a Facebook-inspired visual language: confident blue, white surfaces, soft neutral backgrounds, rounded cards, clear typography, and familiar mobile interaction patterns. It does not copy Facebook layouts or brand assets.

## Initial MVP

1. Authentication and role selection
2. Driver onboarding and verification
3. Vehicle onboarding
4. Admin verification dashboard
5. Long-distance trip publishing
6. Route and stop matching
7. Seat and luggage booking
8. Messaging and notifications
9. Payments and payouts
10. Local ride mode

## Local development

```bash
npm install
npm run dev:mobile
npm run dev:web
```

`npm start`, `npm run mobile`, and `npm run dev:mobile` launch Expo in the `mobile/` workspace. `npm run dev` starts both apps. Run installs from the repository root and use the root `package-lock.json` for both workspaces. To clear Metro's cache on Windows, run `npm.cmd start -- --clear`. When invoking Expo directly from the repository root, use `npx.cmd expo start mobile --clear` so it loads the mobile app's configuration and Router entry.

The root development dependency on `expo-router` lets Expo's hoisted route-generation tooling resolve the router when generating mobile route types. Keep its version aligned with `mobile/package.json` when upgrading the Expo SDK.

The long-distance marketplace is the primary launch scope. Local ride dispatch comes after the scheduled-trip flow is production-ready.

> Security: Admin CRM pages and `/api/admin/**` routes are gated in `web/proxy.ts` by Neon Auth plus an administrator check (see [Admin authentication](#admin-authentication)). Confirm `NEON_AUTH_BASE_URL` and `ADMIN_EMAILS` are set in every deployed environment; without them the CRM refuses access rather than opening up.

## Neon backend

The Vaya Admin CRM uses Neon Postgres with Drizzle ORM.

### Environment

Copy `web/.env.example` to `web/.env.local` and set:

```bash
DATABASE_URL="postgresql://user:password@your-neon-pooler-host/neondb?sslmode=require"
DATABASE_URL_UNPOOLED="postgresql://user:password@your-neon-direct-host/neondb?sslmode=require"
NEXT_PUBLIC_SITE_URL="http://localhost:3000"
```

Use the pooled Neon connection string for application traffic. `db:migrate` uses Neon's HTTP driver and the same `DATABASE_URL` as the application, so a separate unpooled connection is not required for migration. Drizzle Studio can use the optional direct/unpooled URL.

### Database commands

Run these from `web/`:

```bash
npm run db:generate
npm run db:migrate
npm run db:check
npm run db:seed
npm run db:studio
```

- `db:generate` creates SQL migrations from `web/lib/db/schema.ts`.
- `db:migrate` applies committed migrations to `DATABASE_URL` in an HTTP transaction, then checks the application tables and columns.
- `db:check` checks the schema without changing the database.
- `db:seed` is idempotent and loads development/demo CRM records.
- `db:seed:ranks` adds demo taxi associations, ranks and routes (see "Long-distance taxi ranks").
- `db:studio` opens Drizzle Studio.

If a deployed request reports `relation "drivers" does not exist`, check the deployment's `DATABASE_URL`. Migrating the database in your local `.env` does not migrate a different Neon branch used by Vercel. Run `npm run db:migrate --workspace web` with the deployed database's connection string securely supplied as `DATABASE_URL`, then run `npm run db:check --workspace web`. Seed only when development/demo records are wanted; seeding is not required to create tables.

### Admin API

The CRM currently uses:

- `GET /api/admin/dashboard` — load drivers, trips, bookings, passengers, payments, safety cases, and activity.
- `PATCH /api/admin/drivers/:id` — update driver verification status.
- `POST /api/admin/trips` — create a trip.
- `POST /api/admin/passengers` — create a passenger.
- `POST /api/admin/safety-cases` — create a safety/dispute case.
- `GET /api/health` — report application/database configuration health.

When `DATABASE_URL` is absent, the Admin CRM explicitly falls back to preview mode and does not claim changes are persisted.

### Deployment

Set `DATABASE_URL` in the deployment environment before enabling production CRM use. Keep `DATABASE_URL_UNPOOLED` available only where migrations run; the runtime application does not need the direct connection. Apply migrations and seed only the environments that need seed data. Database credentials must never use a `NEXT_PUBLIC_` prefix.

## Admin authentication

The Admin CRM is protected with Neon Auth (managed Better Auth).

Required environment variables in `web/.env.local` and the production deployment:

```env
NEON_AUTH_BASE_URL="https://your-neon-auth-base-url"
ADMIN_EMAILS="admin@vaya.co.za"
```

Access rules:

- `/admin/login` is public.
- `/admin/**` requires a valid Neon Auth session.
- `/api/admin/**` returns `401` when signed out and `403` when the signed-in account is not an administrator.
- An account is authorized when its email appears in `ADMIN_EMAILS` or Neon Auth gives it the `admin` role.
- Admin pages are marked `noindex`.

Neon Auth setup for the target branch:

1. Provision Neon Auth with the Better Auth provider on the same Neon branch used by the CRM.
2. Allow `http://localhost:3000` for local development.
3. Add the production Vaya domain to Neon Auth trusted domains before deploying.
4. Create the administrator user in Neon Auth.
5. Either assign the `admin` role or add the account email to `ADMIN_EMAILS`.
6. Copy the branch's Neon Auth base URL into `NEON_AUTH_BASE_URL`.

The public landing-page footer includes an **Admin** link. Unauthenticated users are redirected to `/admin/login`.

## Mobile authentication

The mobile app signs in through the Next.js `/api/mobile/auth/*` routes. Set `EXPO_PUBLIC_API_URL` in `mobile/.env` to the backend origin, without an `/api` suffix, and reload Expo after changing it.

Configure `NEON_AUTH_BASE_URL` on the backend for the intended Neon branch. Set `NEON_AUTH_ORIGIN` to the public origin registered in that branch's Auth trusted domains (for example, `https://vaya-wego.vercel.app`). If it is empty, the backend uses `NEXT_PUBLIC_SITE_URL` or the Vercel production domain.

For Expo Web against a deployed backend, add the exact browser origin to the comma-separated `MOBILE_WEB_ORIGINS` setting, for example `http://localhost:8081`. Native Expo Go does not need browser CORS settings. Production does not allow arbitrary browser origins.

Sessions remain encrypted on native devices, survive temporary backend outages, and are cleared when expired or when signing out. If Neon requires email verification, sign-up prompts the user to verify before signing in.

Run the authentication regression checks from the repository root:

```bash
node --test scripts/mobile-auth.test.cjs
```

## Long-distance taxi ranks

Vaya also sells seats on long-distance taxis that load at a rank and leave when full. This runs next to the private rides: both appear in the same search.

How it is set up (admin dashboard, **Taxi ranks**):

1. Add the **association**, then its **rank** (name, town, address and, if known, map position).
2. Add a **route** from the rank: destination, fare, online booking fee per seat, seats per taxi, **taxis a day**, first and last taxi, minutes between taxis and trip time. **Towns on the way** lists where passengers can get off before the last town, one per line, each with its own fare if it is cheaper ("Tzaneen, 400").
3. Add a **marshal** by the email they use in the app. They sign up in the app as usual; a "Rank marshal" entry then appears on their profile.
4. Turn **Taxi seat sales** on at the top of the page. Sales are off until an admin turns them on, and can be paused again at any time.

How it works:

- A route offers a taxi for each time slot between its first and last taxi. A slot only becomes a real taxi (`TX-…`) when its first seat is booked. When a taxi fills, the next booking for that slot opens a second taxi.
- The time on a taxi is an estimate. The marshal updates it ("leaving in 20 min") and it stays bookable until the marshal sends it off.
- Passengers **pay online** when they book (fare plus the booking fee, through PayFast): a seat is only held for someone who pays for it. The app does not offer "reserve now, pay cash at the rank", and the booking API refuses it. The ticket screen shows the booking code, the rank and, once assigned, the taxi's number plate.
- The marshal assigns the taxi, checks passengers in by booking code, counts walk-up passengers (who pay the fare at the rank) and marks the taxi as left.
- A taxi trip closes itself once its trip time has passed. Only a marshal's "Taxi has arrived" records an arrival; a trip closed by time alone shows as "Trip closed", not "Arrived".

Finding a taxi:

- **Towns on the way.** A search for a town finds every taxi that ends there or passes it. Pretoria to Phalaborwa via Polokwane, Tzaneen and The Oaks is found by someone searching for The Oaks, at the fare to The Oaks. The taxi screen asks "Where do you get off?", the booking charges that town's fare, and the ticket and the marshal's list show where the passenger gets off. Stops are for getting off only: everyone boards at the rank.
- **Taxi ranks list.** The app's **Taxi ranks** screen (`GET /api/public/ranks`) lists every active rank, nearest first when the phone's position is known, with its routes, the towns they pass, fares and hours. Typing a town keeps the ranks whose taxis go to or through it.

Rules that keep the app from promising what the rank cannot deliver:

- **Taxi supply.** Bookings never open more taxis on a day than the route's **taxis a day**. Once that many taxis are in use, the remaining times show as sold out. **Set a date** on a route gives one date its own number of taxis or closes it (strike, holiday). A route with 0 taxis a day sells nothing. Taxis a marshal opens at the rank count as in use.
- **Seat deadlines.** A booking must be paid within 15 minutes. The ticket shows the deadline. After it, the seat goes back on sale and the ticket shows "Seat expired". If the marshal moves the leaving time later, deadlines move later too; an earlier time never shortens them.
- **Trips that have left.** Nothing can be paid on a trip that has left, in the app or on the server. An unpaid seat on a ride whose leaving time has passed is released as "Expired". A trip nobody ended (a ride the driver never completed, a taxi the marshal never sent off) is closed automatically 12 hours after its leaving time: paid seats are recorded as travelled, unpaid ones as expired.
- **Older cash reservations.** Cash reservations made before online-only booking still work: the marshal takes the cash at check-in, and one not checked in 20 minutes before the leaving time is released.
- **Leaving early.** When a marshal sends a taxi off before a booked passenger is late, that passenger is moved to the next taxi for the same time (one is opened if needed) and keeps their deadline. A passenger who is late is released if unpaid, or marked `Missed` if paid, for an administrator to rebook or refund.
- **Late money.** A payment that arrives after its seat was released does not take the seat back. It is logged as "Paid after the seat was released: rebook or refund" for an administrator.
- **Pausing.** Pausing sales, an association or a route stops new bookings only. Existing tickets, payment notifications and the marshal's screens keep working.
- **Records.** Check-ins, cash received, walk-ups, leaving-time changes, moves and releases are written to the activity log with the marshal who did them.

Expired seats are released, and old trips closed, whenever someone searches, opens their trips or a ticket, or opens a rank screen. To release them on a timer as well, have a scheduler call `GET /api/cron/rank-jobs` every minute or so with `Authorization: Bearer <CRON_SECRET>` (Vercel Cron sends this header itself once `CRON_SECRET` is set; frequent schedules need a paid Vercel plan).

Code: `web/lib/db/ranks.ts` (booking, marshal and admin logic), `web/app/api/mobile/marshal`, `web/app/api/admin/ranks` and `web/app/api/cron/rank-jobs` (routes), and in the app `ranks`, `ticket/[id]`, `rank-marshal` and `rank-load/[id]`. The tables come from migrations `0005_taxi_ranks`, `0006_rank_supply_and_holds` and `0007_route_stops`; run `npm run db:migrate` in `web/` before deploying this code.

Demo data for testing (five ranks and eleven routes, including Pretoria Bosman to Phalaborwa via Polokwane, Tzaneen and The Oaks), run from `web/`:

```bash
npm run db:seed:ranks                                  # add or refresh the demo ranks
npm run db:seed:ranks -- --sales                       # ...and turn taxi seat sales on
npm run db:seed:ranks -- --marshal=you@example.com     # ...and make that app account a marshal at Bosman (--rank=wanderers for another)
npm run db:seed:ranks -- --remove                      # delete the demo data again
```

It writes to `DATABASE_URL`. Everything it adds belongs to associations named "… (demo)", so it is easy to tell apart and `--remove` takes only that. `--remove` refuses while a paid booking exists on a demo taxi unless `--force` is added.

Run every regression check, including the taxi rank rules, from the repository root:

```bash
npm test
```

The rank rules (`scripts/rank-rules.test.mts`) run the real data layer against an in-memory Postgres built from the committed migrations. They use one connection, so they do not prove what happens when two bookings race for the last seat; that needs a real Postgres.

## Mobile payments

Vaya checkout uses [PayFast](https://payfast.io) through the Next.js backend. Merchant credentials and the passphrase stay on the server; the Expo app never sees them, and passengers enter card or bank details only on PayFast's hosted page.

Required backend environment variables (see `web/.env.example`):

```env
PAYFAST_MERCHANT_ID="10000100"
PAYFAST_MERCHANT_KEY="..."
PAYFAST_PASSPHRASE="..."   # must match PayFast dashboard > Settings > Security
PAYFAST_SANDBOX="true"     # remove for live payments
PAYFAST_PUBLIC_URL=""      # optional; defaults to NEXT_PUBLIC_SITE_URL
```

PayFast setup:

1. Create a sandbox account at https://sandbox.payfast.co.za and copy its merchant ID, merchant key and passphrase into the backend environment with `PAYFAST_SANDBOX=true`.
2. Make sure the backend is reachable over public HTTPS. PayFast posts payment notifications (ITNs) to `/api/payments/payfast/notify`, so payments cannot confirm against `localhost`. Test against the deployed backend, or set `PAYFAST_PUBLIC_URL` to a tunnel URL.
3. For production, use the live merchant credentials, set a passphrase in the live PayFast dashboard, and remove `PAYFAST_SANDBOX`.

Payment lifecycle:

- Vaya creates the booking first as `Awaiting payment`; the seats are held.
- `POST /api/mobile/payments/initialize` records a `Pending` payment and returns a checkout link that expires after 30 minutes.
- The app opens that link. `/payment/checkout` signs the PayFast fields (MD5 with the passphrase) and auto-submits them to PayFast's hosted checkout.
- PayFast sends an ITN to `/api/payments/payfast/notify`. Vaya checks the signature, merchant ID and amount, then confirms the notification with PayFast's `/eng/query/validate` endpoint before recording anything.
- `COMPLETE` marks the payment `Settled` and the booking `Paid / Confirmed`. `FAILED` or `CANCELLED` marks the attempt `Failed`. Settlement is idempotent, so repeated ITNs are safe.
- If a second checkout attempt for an already-paid booking also settles, it is logged as a `payment_duplicate` activity so an administrator can refund it.
- After checkout the app polls `/api/mobile/payments/verify`, which reports the ITN-confirmed status. Passengers can retry a failed or abandoned attempt without creating a second booking.

Run the payment checks from the repository root:

```bash
node --test scripts/payfast.test.cjs
```

The signature tests include a fixed vector from PayFast's official PHP SDK.
