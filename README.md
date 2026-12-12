# CrackAStore

Commerce platform for small online sellers in Pakistan: cash on delivery first.

> Other tools confirm the order. We make sure the cash comes back.

One monorepo, several apps. Each app is **deployed on its own**, but they all share **one database** and **one
sign-in**.

```
apps/web            Karobar platform (Next.js): landing page, merchant admin (/admin), storefronts, sign-in   :3000
apps/worker         Background jobs (pg-boss): daily summary, WhatsApp admin agent
apps/whatsapp       WhatsApp gateway (Next.js): Evolution connect, chats, webhook → enqueue agent turns      :3001
apps/autoPost       Social Sync (Karobar Social): Instagram posts from the catalogue            :3003

packages/db         Prisma schema + migrations for the ONE shared database, row-level security, client
packages/auth       ONE sign-in for every app: Better Auth config, session + active-store helpers, cross-app redirects
packages/env        Loads the ONE shared .env (repo root) into every app, script and test
packages/ui         Design tokens, Tailwind theme, shared components
packages/store      Session-free order/COD/stock ops shared by the admin UI and the WhatsApp agent tools
packages/gateway    Evolution client + sendTextMessage (WhatsApp app and worker)
packages/mcp        In-process MCP tools, YES confirmation gate, runAdminTurn (Vercel AI SDK)
packages/shared     Small shared types and helpers (incl. whatsapp-agent queue name)

services/evolution  Evolution API (WhatsApp) Docker stack, with its OWN separate Postgres/Redis
```

- [How the apps fit together](#how-the-apps-fit-together)
- [Set up](#set-up)
- [Deploying each app separately](#deploying-each-app-separately)
- [Adding a new app (e.g. Social Sync)](#adding-a-new-app-eg-social-sync)
- [Platform: how to test, what's built, operations](#how-to-test)
- [WhatsApp admin agent](#whatsapp-admin-agent)
- [WhatsApp gateway reference](#evolution-api-endpoints-v237)

For a folder-by-folder guide to the platform code, see [STRUCTURE.md](STRUCTURE.md).

## How the apps fit together

**One database.** Every app connects to the same PostgreSQL (Neon) database with the same `DATABASE_URL`, through
`@crackastore/db`. There is one Prisma schema (`packages/db/prisma/schema.prisma`) and one migration history. The
app role `crackastore_app` is subject to row-level security, so every store's data stays isolated; all store queries
run inside `withTenant(storeId, …)`. Products, orders, customers and stores are the same rows in every app.

The only exception is Evolution (`services/evolution`): it keeps its **own** Postgres and Redis for WhatsApp session
state. The WhatsApp app stores the business side (which store owns which instance, chats, messages) in the shared
database.

**One sign-in.** `@crackastore/auth` holds the Better Auth configuration. Every app builds the same instance (same
`BETTER_AUTH_SECRET`, same database, same `BETTER_AUTH_URL`), so any app can read the session cookie. Only the
platform has sign-in screens and `/api/auth`:

1. A signed-out visitor opens `whatsapp.…/whatsapp`.
2. The WhatsApp app redirects to `app.…/login?next=https://whatsapp.…/whatsapp`.
3. After signing in, the platform sends them back (only to URLs of our own apps: `BETTER_AUTH_URL`,
   `WHATSAPP_APP_URL`, `SOCIAL_APP_URL`, `AUTH_TRUSTED_ORIGINS`).
4. Every app picks the same **active store**: the one chosen in the platform's store switcher (`kb_store` cookie), or
   the merchant's first store.
 
Signing out in any app signs out everywhere.

For the cookie to reach every app, the apps must share a parent domain (e.g. `app.crackastore.com`,
`whatsapp.crackastore.com`) with `AUTH_COOKIE_DOMAIN=.crackastore.com`. On localhost the
apps run on different ports of the same host, so nothing is needed.

**One env file.** Locally, every app, script and test reads `<repo root>/.env` (via `@crackastore/env`). A single
app can override a value in `apps/<app>/.env.local`. Real environment variables always win, which is what
deployments use.

## Set up

Needs Node 24 and pnpm (`corepack enable pnpm`). Docker only for the optional local Postgres and for Evolution.

```bash
pnpm install
cp .env.example .env
```

Fill in `.env` (every variable is documented there). Generate `BETTER_AUTH_SECRET` with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Database, either:

- **Neon** (shared): set `DATABASE_URL` (pooled, as `crackastore_app`) and `MIGRATE_DATABASE_URL` (direct, owner),
  then `pnpm db:migrate`.
- **Local Docker Postgres**: `pnpm db:setup` (Postgres on :5433, migrations, app role, demo data).

Run:

```bash
pnpm dev                 # every app
pnpm dev:web             # platform + worker only
pnpm dev:whatsapp        # WhatsApp gateway only (start Evolution first: services/evolution)
```

Sign in at http://localhost:3000/login (demo: `demo@crackastore.com` / `crackastore-demo-1` after seeding).
WhatsApp is set up in the Store admin at /admin/whatsapp.

Checks: `pnpm typecheck`, `pnpm lint`, `pnpm test` (the database integration tests in `packages/db/test`,
`apps/web/test` and `apps/worker/test` write test data through `MIGRATE_DATABASE_URL`: point it at a local or
throwaway database before running them).

## Deploying each app separately

Every app is its own deployable. They only share the database and the auth values.

| App | Typical host | Root directory | Build / start |
| --- | --- | --- | --- |
| `apps/web` | Vercel project (or any Node host) | `apps/web` | `next build` / `next start` |
| `apps/whatsapp` | Vercel project (or any Node host) | `apps/whatsapp` | `next build` / `next start --port 3001` |
| `apps/worker` | Long-running Node process, **or** inside `apps/whatsapp` on Vercel (below) | repo root | `pnpm --filter @crackastore/worker start` |
| `services/evolution` | EC2 / ECS with Docker | `services/evolution` | `docker compose up -d` (own database) |

On Vercel: create one project per app from this repository and set its **Root Directory** to the app folder. Vercel
installs the whole pnpm workspace (which also generates the Prisma client). To skip builds when an app didn't change,
set the Ignored Build Step to `npx turbo-ignore`. Outside Vercel, `npx turbo prune @crackastore/<app> --docker` gives
a minimal Docker build context for one app.

**Background jobs on Vercel (no always-on worker).** Set `RUN_JOBS_INLINE=1` on the web and WhatsApp projects. The
worker's handlers (`apps/worker/src/jobs.ts`) then run inside the WhatsApp app:

- Right after a job is queued: the Evolution webhook runs WhatsApp agent replies and confirmation replies after it
  answers (`after()`), and checkout asks `POST /api/cron/jobs` (header `x-internal-secret`) to send the confirmation.
- On a clock: `.github/workflows/background-jobs.yml` calls `/api/cron/jobs` with `Authorization: Bearer
  CRON_SECRET` every 30 minutes for reminders, no-reply checks, retries, the 21:00 evening summary and pg-boss
  maintenance. It needs the repository secret `CRON_SECRET`. The WhatsApp project also needs `CRON_SECRET` and the
  `AI_*` keys. pg-boss `groupConcurrency` keeps one job per chat running; an advisory lock keeps the periodic work
  to one run at a time.

**Environment per app.** Set the **same values** for the shared variables in every app that uses them:

| Variable | web | worker | whatsapp |
| --- | :-: | :-: | :-: |
| `DATABASE_URL`, `DATABASE_POOL_MAX` | ✓ | ✓ | ✓ |
| `MIGRATE_DATABASE_URL` | | ✓ (job queue) | ✓ (enqueue agent) |
| `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `AUTH_COOKIE_DOMAIN` | ✓ | | ✓ |
| `WHATSAPP_APP_URL`, `SOCIAL_APP_URL`, `AUTH_TRUSTED_ORIGINS` | ✓ | | ✓ |
| `RESEND_API_KEY`, `EMAIL_FROM` | ✓ | ✓ | |
| `ROOT_DOMAIN`, `APP_HOST`, `ERROR_WEBHOOK_URL`, `UPLOAD_DIR` | ✓ | | |
| `AWS_S3_BUCKET`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | ✓ (product images) | | |
| `VERCEL_API_TOKEN`, `VERCEL_PROJECT_ID`, `VERCEL_TEAM_ID`, `HOSTINGER_API_TOKEN`, `STORE_CNAME_TARGET` | ✓ (store subdomains) | | |
| `CRON_SECRET` | ✓ (`/api/cron/domains`) | | |
| `EVOLUTION_API_URL`, `EVOLUTION_API_KEY` | ✓ (WhatsApp page) | ✓ (agent replies) | ✓ |
| `EVOLUTION_WEBHOOK_URL`, `EVOLUTION_WEBHOOK_SECRET` | ✓ (WhatsApp page) | | ✓ |
| `AI_API_KEY`, `AI_PROVIDER`, `AI_MODEL` | | ✓ (admin agent) | |
| `INTERNAL_API_SECRET` (app-to-app) | ✓ | | ✓ |

`DATABASE_URL` is needed at build time too (the platform prerenders store pages).

**Migrations run once, not per app.** The schema belongs to `packages/db`. Run `pnpm db:migrate` (with
`MIGRATE_DATABASE_URL` set) from CI or your machine before deploying apps that need the new schema. Never let
several app deploys migrate concurrently.

**Example production layout**

| Host | App | Env |
| --- | --- | --- |
| `app.crackastore.com` | web | `BETTER_AUTH_URL=https://app.crackastore.com`, `APP_HOST=app.crackastore.com` |
| `whatsapp.crackastore.com` | whatsapp | `WHATSAPP_APP_URL=https://whatsapp.crackastore.com` |
| `evolution.crackastore.com` | Evolution | `EVOLUTION_WEBHOOK_URL=https://whatsapp.crackastore.com/api/webhooks/evolution` |

All apps: `AUTH_COOKIE_DOMAIN=.crackastore.com` and every `*_APP_URL` set as above. Store subdomains
(`<slug>.crackastore.com`) also receive the session cookie then; it is httpOnly and storefronts render only our own
components, never merchant code. If you'd rather keep it off store hosts, put the apps on a separate domain (e.g.
`*.crackastore.app`) and set `AUTH_COOKIE_DOMAIN` to that.

## Adding a new app (e.g. Social Sync)

1. Create `apps/social` (copy `apps/whatsapp` as a starting point for a thin app), name it `@crackastore/social`, port 3003.
2. Depend on `@crackastore/db`, `@crackastore/auth` and `@crackastore/env` (`workspace:*`).
3. In `next.config.ts` call `loadRootEnv()`; add a `proxy.ts` and a `requireAppContext()` helper like WhatsApp's,
   using `appUrl("social")`.
4. New tables go in `packages/db/prisma/schema.prisma` with a `tenantId`, plus row-level security in the migration
   (copy the policy block from `20261212120000_whatsapp`).
5. Set `SOCIAL_APP_URL` everywhere so sign-in can send users back to it.

# Platform (apps/web, apps/worker)

## How to test

### 1. Automated checks (no browser)

```bash
pnpm check
```

Runs typecheck, lint and the unit and database tests across all packages. The database tests write test data: point `MIGRATE_DATABASE_URL` at a local or throwaway database first.
A pass ends with every task successful. What they cover:

| Package | Tests |
| --- | --- |
| `packages/db` | Row-level security: cross-tenant reads, forged ids, inserts, updates, deletes all blocked; secret encryption |
| `packages/mcp` | Tool schemas never expose tenant/store ids; YES confirmation matcher; non-YES clears pending; writes return `confirmation_required` without packing/booking/sending; turn skips `already_replied` |
| `apps/worker` | WhatsApp agent job skips non-admin and does not resend on `already_replied` |
| `apps/web` | Ledger totals equal the settlement rows; repository-level tenant isolation; host routing; CSV import (48 rows); product validation; rich text and link safety; editor block validation; Urdu messages; phone numbers |
| `packages/ui` | Every component, money formatting, store theme validation |

### 2. End-to-end tests (real browser)

The suites drive your installed Chrome against a production build. Terminal 1:

```bash
pnpm build
pnpm --filter @crackastore/web start
```

Terminal 2:

```bash
pnpm --filter @crackastore/web e2e
```

You should see `E2E OK` five times:

| Suite | What it proves |
| --- | --- |
| `checkout` | A phone customer places a COD order; the merchant sees it (~2 s); confirm & pack moves it to Dispatch |
| `merchant` | Bulk booking in Dispatch; an editor change is live on the store < 1 s after Publish |
| `catalog` | Product with a photo is live on the store; a 48-row CSV imports with correct stock and prices |
| `pages` | A Returns page appears in the footer; typed `<script>` shows as text, `javascript:` links are dropped |
| `onboarding` | New merchant signs up, creates a store; the store is live on its subdomain |

The suites add test orders, products and stores to the database. `pnpm db:setup` resets the demo stores
(extra stores created by the onboarding suite remain).

If a suite fails, it saves a screenshot to `apps/web/e2e/failure.png`. Set `CHROME_PATH` if Chrome isn't in the
default Windows location.

### 3. Click through it yourself

```bash
pnpm dev:web    # web on :3000 + worker
```

Use Chrome or Edge: `*.localhost` subdomains resolve to your machine there, so each store gets its own host.

| What | URL | Login |
| --- | --- | --- |
| Merchant admin | http://localhost:3000/admin | `demo@crackastore.com` / `crackastore-demo-1` |
| English store | http://noortextiles.localhost:3000 | — |
| Urdu store (right to left) | http://zaristudio.localhost:3000 | — |
| New merchant sign-up | http://localhost:3000/signup | any email — confirm it with the link from the dev mailbox (below) |
| Component gallery | http://localhost:3000/ui | — |
| Health check | http://localhost:3000/api/health | — |

A good path through the app:

1. **Order as a customer.** On the Noor store, open a product → Add to cart → Checkout. Use phone `300 1234567`,
   any city and an address of 8+ characters → Place order. You land on the tracking page.
2. **Handle it as the merchant.** Admin → Orders shows the new order within ~10 s. Open it → **Confirm & mark
   packed** → Dispatch → **Book** → back on the order, **Print label**.
3. **Watch it move.** The worker advances the parcel over the following hours. Run a sync now with
   `pnpm --filter @crackastore/worker sync-once`.
4. **Edit the store.** Admin → Storefront → Open editor → change the hero headline → **Publish** → refresh the store.
5. **Everything else.** Dispatch scan box (type an order number + Enter); COD ledger → Dispute; Settings → connect
   Leopards (any key of 8+ characters works in the sandbox); Settings → Store → switch language to Urdu;
   Products → Import CSV; Storefront → Add page; Customers; Billing.

**Emails** (order alerts, password reset, verification, daily summary) print in the `pnpm dev` terminal as
`[email:dev]` until `RESEND_API_KEY` is set. Each one is also saved as JSON in `apps/web/.dev-mail/`, so you can
open confirmation and reset links from there.

**Sign-up and sign-in:** new accounts must confirm their email before they can sign in (no session is created
until then). Passwords need 8+ characters with a letter and a number. Signing in with an unconfirmed email sends
a fresh link. Signed-in users visiting `/login` or `/signup` go straight to the admin.

## What's built

All 12 Figma screens, the four screens that weren't designed yet, and the brief's done-checks for steps 1–8.

**Merchant admin**
- Dashboard (01): COD waiting, orders today, parcel pipeline, latest orders, COD ledger, needs attention; refreshes every 10 s
- Dispatch station (02): ready-to-ship table with bulk select, fix-city, bulk booking, barcode scan to verify handover, recent scans
- Storefront editor (03): sections list, live preview, device toggle, add/hide/reorder sections, undo, theme colours, autosaved draft, Publish
- Onboarding checklist (06): four steps driven by real data, live store preview
- Products (07): filter tabs, search, stock bars, low-stock highlight, bulk select
- Order detail (08): items and COD due, parcel timeline, rider card, customer and return-risk cards, confirm & pack, cancel (restocks), print label
- COD ledger (09): four money cards, money-flow bar, settlement batches, mismatch review and dispute
- Delivery and domain (10): city name mapping, custom domain DNS check
- Not in Figma yet, built from the shared components: add/edit product (with image upload and margin), four-step CSV import, store settings, store pages, customers list, billing usage, sign in / sign up / password reset, store creation
- 4×6 shipping labels with scannable barcodes

**Storefront** (per store host, cached until the merchant changes something)
- Home from JSON blocks (11 section types), product page (11), cart (12), COD checkout (04), order tracking (05), content pages with header/footer menus
- English or Urdu per store, with right-to-left layout and the Urdu font loaded only when needed
- Minimum order and COD limit enforced; free-delivery threshold; checkout honeypot and per-IP rate limit

**Platform**
- Multi-tenancy: host routing in `proxy.ts`, Postgres row-level security on every tenant table, tested
- Auth with Better Auth: email + password, verification and reset emails, multiple stores per account
- Plans and limits (products enforced, monthly orders metered), daily summary email
- Error reporting hook, health check, backup and restore-test scripts

## What's pending

**Needs credentials or accounts**

| Item | Today | To finish |
| --- | --- | --- |
| Email delivery | Printed to the console | Set `RESEND_API_KEY` and a verified `EMAIL_FROM` domain |
| Image storage | S3 when `AWS_S3_BUCKET` is set; otherwise local disk (`UPLOAD_DIR`) | Bucket, region, and IAM keys in the root `.env` |
| Custom domains | DNS check works; domains go live on a correct CNAME | Register hostnames with Cloudflare for SaaS (SSL) |
| Online payments | COD only; "Pay online" shows "coming soon" | Merchant gateway (e.g. Safepay), hosted checkout only |
| Merchant billing | Plans shown; upgrades by message, invoiced manually | Payment method for subscriptions |
| Support WhatsApp number | Placeholder link on the onboarding page | Real number in `get-started/page.tsx` |

**Not built yet**
- Collection pages (`/collections/...`). Hero and menu links that point there currently 404.
- Store search, and a second theme (the plan calls for two)
- Promo codes: the cart field exists but no code is ever valid
- Per-variant inventory and prices: stock is per product, colours and sizes are options
- Customer WhatsApp ordering agent (admin agent is live; customers still get a static polite reply)
- WhatsApp/SMS order updates to customers (the tracking page links to WhatsApp only)
- Buttons with no action yet: Export for accountant, Download proof pack, Call rider, New order (opens the orders list), the sidebar store button (switching works from the Store select below the menu)
- Settings → Payments and Team (placeholders), customer detail page
- Drag-and-drop section reordering in the editor (move up/down buttons work)
- Admin in Urdu (storefronts are translated; the admin is English)
- Rate limiting is in-memory (fine for one instance; use a shared store when running several)
- CI pipeline (GitHub Actions running `pnpm check` and the E2E suites)
- An accessibility audit: the grey and red text colours from the brand tokens are below WCAG AA contrast on light backgrounds

## Domains

The platform runs on **crackastore.com** (set by `ROOT_DOMAIN`, defined once in `apps/web/lib/config.ts`).

| Host | Serves |
| --- | --- |
| `crackastore.com` | Landing page |
| `app.crackastore.com` | Merchant admin and sign-in (`APP_HOST` in production) |
| `<store>.crackastore.com` | Each store's free address, e.g. `noortextiles.crackastore.com` |
| `stores.crackastore.com` | CNAME target merchants point their own domain at |
| `<store>.localhost:3000` | A store in local development |

DNS needed in production: an A/AAAA (or CNAME) record for `crackastore.com` and `app.crackastore.com`, and
`stores.crackastore.com` pointing at the app for custom domains.

**Store subdomains are set up automatically.** With `VERCEL_*` and `HOSTINGER_API_TOKEN` set, creating a store
(`apps/web/lib/domains`):

1. adds `<slug>.crackastore.com` to the Vercel project (`POST /v10/projects/{id}/domains`; Vercel issues TLS),
2. adds `<slug> CNAME <Vercel's recommended target>` in the `crackastore.com` zone at Hostinger
   (`POST /api/dns/v1/zones/{domain}/records`),
3. if Vercel answers `verified: false`, adds its TXT challenge at `_vercel.crackastore.com` and calls
   `POST /v9/projects/{id}/domains/{host}/verify`. TXT values are only ever **appended**: every store has its own
   value at that same name, so overwriting would un-verify other stores. While Vercel can't see the record yet
   (`missing_txt_record`) the address shows "Verifying" and is checked again: every 30 s while Settings is open,
   and by `GET /api/cron/domains` (send `Authorization: Bearer <CRON_SECRET>`; schedule it every few minutes,
   e.g. Vercel Cron on Pro or any external scheduler).

The address stays "Setting up" until every step succeeds. Store creation never fails because of them: the error is saved on
the domain row and the owner sees it under Settings → Couriers and domain with **Try again** (each step is safe to
repeat). Without those variables (local development) addresses are live at once.

**One address, one store.** `tenants.slug` and `domains.host` are unique and must be lowercase (database
constraints), so two people racing for the same address get exactly one store; the other sees "That address is
taken". A host already on another Vercel project is refused, not shared.

## How it fits together

**Tenancy.** `proxy.ts` sends the app host to the admin and every other host to `/sites/[host]` (no DB calls).
Storefronts resolve the store from the host; the admin from the session's membership and the active-store cookie.
Repositories are created for one store, and no method takes a tenant id.

**Row-level security.** Every tenant table has a `tenant_isolation` policy on `app.tenant_id`. The app connects as
`crackastore_app`, which doesn't own the tables, so RLS always applies; `withTenant()` sets the store per transaction.

**Caching.** Storefront reads are `"use cache"` with tags (`host:`, `t:{id}`, `t:{id}:products`, `t:{id}:pages`);
merchant changes call `updateTag`, so pages stay static and update on the next request. Cart, checkout and
tracking are per-request.

**Money** is integer paisa everywhere and becomes text only in `formatMoney` / `<Money>`.

**Merchant content is data, never code.** Pages are JSON blocks validated field by field; rich text is a small
Markdown subset rendered by our components (no HTML); theme colours must be hex; links must be store-relative or https.

**Design rules.** Tokens live in `packages/ui/src/styles/tokens.css`; Tailwind's default colours, radii and shadows
are removed, so only tokens compile. Screens are built from `@crackastore/ui`, and logical CSS properties are used
throughout so Urdu mirrors correctly.

Sample data in the seed mirrors the made-up Figma content and is for development only.

## Operations

- `GET /api/health`: 200 when Postgres is reachable (for uptime checks)
- Server errors: one JSON line per error on stderr; set `ERROR_WEBHOOK_URL` to also POST them (cookies and auth headers are never sent)
- Backups: `scripts/backup.sh` (pg_dump, keeps 14); `scripts/restore-test.sh <file>` restores into a scratch database and compares row counts
- Worker: `pnpm --filter @crackastore/worker start` (one process; pg-boss uses the `pgboss` schema; also runs the WhatsApp admin agent)
- `DATABASE_POOL_MAX` sets connections per process (default 5; build workers use 2)

# WhatsApp gateway (apps/whatsapp)

The WhatsApp app has no pages: it is the gateway that receives Evolution's webhook and sends messages for the other apps (`/api/gateway`). Opening it in a browser redirects to the Store admin.

Connect a store's WhatsApp in the Store admin: **WhatsApp** (`/admin/whatsapp`) → enter the admin phone → **Connect WhatsApp** → scan the QR. The page shows the connection and recent messages. Evolution must be running (see [services/evolution/README.md](services/evolution/README.md)). Messages from the admin phone are tagged `admin`, everyone else `customer`.

## WhatsApp admin agent

Admin WhatsApp is the control channel for the store. There is **no customer ordering agent** and **no public MCP HTTP port** in this pass — tools run in-process inside the worker.

**Routing**

1. Evolution POSTs `MESSAGES_UPSERT` to the WhatsApp app.
2. The webhook persists the message under `withTenant` and tags `admin` vs `customer` from `adminPhone`.
3. **Customer** inbound text → fixed polite reply via `sendTextMessage` (no model).
4. **Admin** inbound text → enqueue pg-boss job `whatsapp-agent` (`{ tenantId, sessionId, messageId }`) and return 200. The WhatsApp app needs `MIGRATE_DATABASE_URL` only for enqueue.

**Worker**

- Consumes `whatsapp-agent` with `groupConcurrency: 1` keyed by `sessionId` (one active turn per chat).
- Reloads the message inside `withTenant`, then `runAdminTurn` (`@crackastore/mcp`).
- Replies and tool sends go through `@crackastore/gateway` `sendTextMessage` (needs `EVOLUTION_API_*` on the worker).
- LLM: `AI_API_KEY`, optional `AI_PROVIDER` (`openai` \| `anthropic`) and `AI_MODEL`. No live LLM calls in CI tests.

**Tools and YES**

- Reads run immediately; money is shown in PKR. Writes only store a pending action and ask the admin to reply **YES** (also `haan` / `han` / `ji` / `jee` / `confirm`). The model cannot pass `confirmed: true`.
- A non-YES message clears pending so a later YES cannot hit a stale action. Pending expires after 10 minutes.
- `confirm_and_pack` packs only (no auto-book). Booking is a separate confirmed tool.
- `archive_product` sets status to **draft** (soft hide); there is no hard delete from WhatsApp.
- Agent status moves are merchant-only: `to_confirm` ↔ `packed`, `packed` → `booked`, plus `cancel_order`. Courier stages (`picked_up`, `in_transit`, `delivered`, `returned`, …) stay on the admin website / courier sync.

Reads:

| Tool | Purpose |
|------|---------|
| `get_dashboard` | Today's store summary |
| `list_orders` | Filter by stage, phone, number, or query |
| `get_order` | One order by number |
| `get_orders_by_phone` | Recent orders for a customer phone |
| `get_cod_summary` | COD settlement summary |
| `list_disputes` | Unresolved COD disputes |
| `get_customer` | Customer by phone |
| `check_stock` | Search products and stock |
| `list_low_stock` | Low-stock products |

Confirmation-gated writes:

| Tool | Purpose |
|------|---------|
| `confirm_and_pack` | Pack a to-confirm order |
| `book_parcels` | Book packed parcels with the courier |
| `send_whatsapp` | Message a customer |
| `add_product` | Create a product (no images) |
| `update_product` | Update by SKU |
| `archive_product` | Hide product (draft) |
| `update_stock` | Adjust stock by SKU |
| `create_order` | Create a COD order (name, city, address required) |
| `update_order_status` | `packed` / `booked` / back to `to_confirm` |
| `update_order_details` | Edit pending order customer fields |
| `cancel_order` | Cancel with reason (YES cancels; NO keeps it) |

Later lead agent may reuse (still admin-only today): `check_stock`, `create_order`, `get_orders_by_phone`, `update_order_details`. Catalog source: `packages/mcp/src/tools/catalog.ts`.

**Audit / idempotency**

- `AgentToolCall`, `AgentPendingAction`, `AgentTurn` (RLS) record tool I/O and turn status.
- `AgentTurn.inboundMessageId` is unique; retries that are already `replied` skip sending again (`retryLimit` 2).

Local check: Evolution + `pnpm dev:whatsapp` + `pnpm --filter @crackastore/worker start`, set `AI_API_KEY`, message the linked admin phone.

## Evolution API endpoints (v2.3.7)

Base URL: `EVOLUTION_API_URL` (local: `http://localhost:8080`).

Auth on every call (except health): header `apikey: <EVOLUTION_API_KEY>`.

| Method | Path | Purpose |
|--------|------|---------|
| `GET` | `/` | Health / welcome (no API key required) |
| `POST` | `/instance/create` | Create Baileys instance (+ optional webhook / QR) |
| `GET` | `/instance/connect/{instance}` | Start connect and return QR (`base64`) |
| `GET` | `/instance/connectionState/{instance}` | Connection state: `open` / `connecting` / `close` |
| `POST` | `/webhook/set/{instance}` | Set per-instance webhook URL, events, and headers |
| `POST` | `/message/sendText/{instance}` | Send text (`{ "number", "text" }`) |
| `POST` | `/chat/findMessages/{instance}` | Fetch chat history from Evolution |

### Webhook (Evolution → WhatsApp gateway)

Evolution **POSTs** to the WhatsApp app (`EVOLUTION_WEBHOOK_URL`), not an Evolution path:

- URL: `POST /api/webhooks/evolution`
- Header: `x-wapas-webhook-secret: <EVOLUTION_WEBHOOK_SECRET>`
- Events we subscribe to: `QRCODE_UPDATED`, `CONNECTION_UPDATE`, `MESSAGES_UPSERT`

## WhatsApp gateway API

The WhatsApp app (`apps/whatsapp`) exposes only these two routes. Both need a shared secret, not a session.

| Method | Path | Purpose |
|--------|------|---------|
| `POST` | `/api/webhooks/evolution` | Evolution events (`x-wapas-webhook-secret`) |
| `POST` | `/api/gateway/messages` | Send a message from another app (`x-gateway-secret: INTERNAL_API_SECRET`) |

The connect, QR and admin-phone actions run in the Store admin (server actions in `apps/web/lib/admin/whatsapp-actions.ts`, using `@crackastore/gateway`).

Webhook events handled: `QRCODE_UPDATED`, `CONNECTION_UPDATE`, `MESSAGES_UPSERT`.
