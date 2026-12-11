# Project structure

How the CrackAStore monorepo (running on **crackastore.com**) is organised, and where to look when you need to change
something. For setup and testing, see [README.md](README.md).

## Stack

| Layer | Choice |
| --- | --- |
| Monorepo | pnpm workspaces + Turborepo |
| Web app | Next.js 16 (App Router, Cache Components, Turbopack), React 19, TypeScript |
| Styling | Tailwind CSS v4, driven by design tokens in `packages/ui` |
| Database | One PostgreSQL database for all apps (Neon; Docker locally optional), Prisma 7 with the `pg` driver adapter, row-level security |
| Auth | Better Auth (email + password) on the Prisma adapter, shared by every app via `packages/auth` |
| Email | Resend (console fallback in development) |
| Background jobs | pg-boss in a separate worker process |
| Tests | Vitest (unit + database integration), playwright-core with the installed Chrome (E2E) |

## Top level

```
aws-buildathon/
├── apps/
│   ├── web/              Karobar platform: landing page, merchant admin, storefronts, sign-in, API routes (:3000)
│   ├── worker/           Background jobs: courier sync, daily summary, WhatsApp admin agent
│   ├── whatsapp/         WhatsApp gateway: Evolution instance, QR, chats, webhook → enqueue (:3001)
│   └── supply-chain/     Supply Chain (:3002)
├── packages/
│   ├── db/               Prisma schema + migrations for the one shared database, RLS, client, encryption, dev seed
│   ├── auth/             Shared Better Auth config, session/active-store helpers, cross-app sign-in redirects
│   ├── env/              Loads the shared root .env into every app, script and test
│   ├── ui/               Design tokens, Tailwind theme and shared React components
│   ├── couriers/         Courier adapter contract, status maps, sandbox transport
│   ├── store/            Session-free order/COD/stock ops (admin UI + agent tools)
│   ├── gateway/          Evolution client + sendTextMessage
│   ├── mcp/              In-process MCP tools, YES gate, runAdminTurn
│   └── shared/           Small shared types and helpers (incl. whatsapp-agent queue)
├── services/evolution/   Evolution API Docker stack (its own Postgres + Redis)
├── scripts/              backup.sh and restore-test.sh
├── docker-compose.yml    Optional local Postgres on port 5433
├── turbo.json            Task pipeline: build, dev, lint, typecheck, test
├── pnpm-workspace.yaml   Workspace packages and allowed install scripts
├── tsconfig.base.json    Shared TypeScript settings
└── .env.example          Every environment variable, documented (copy to .env)
```

How the pieces depend on each other:

```
apps/web ──────────┬──► packages/ui, packages/store
                   ├──► packages/auth ──► packages/db ◄── apps/worker ──► packages/mcp, gateway, store
                   ├──► packages/couriers ◄───────────────┘
apps/whatsapp ─────┼──► packages/gateway (+ pg-boss enqueue)
apps/supply-chain ─┴──► packages/auth, packages/db, packages/env
```

`packages/*` never import from `apps/*`.

## apps/web

```
apps/web/
├── app/                  Routes (Next.js App Router)
├── components/           App-specific React components
├── lib/                  Server logic, data access, actions, helpers
├── test/                 Database integration tests
├── e2e/                  Browser end-to-end suites
├── proxy.ts              Host routing (runs before every request)
├── instrumentation.ts    Server error reporting
└── next.config.ts
```

### app/ — routes

Folders in brackets are dynamic segments; folders in parentheses are route groups (they don't appear in the URL).

```
app/
├── page.tsx                      Landing page (crackastore.com)
├── _landing/                     Landing-page client pieces: scroll reveal, animated hero phone
├── layout.tsx, globals.css       Root layout, fonts, global styles
├── fonts.ts, fonts-urdu.ts       Fraunces / DM Sans / JetBrains Mono; Noto Nastaliq (Urdu stores only)
├── fonts-store.ts                21 storefront fonts as --font-s-<key> (not preloaded; storefront + editor only)
├── ui/                           /ui — component gallery
│
├── (auth)/                       Sign-in screens (shared two-column layout)
│   ├── login/  signup/  forgot-password/  reset-password/
│   └── start/                    Name your store → creates <slug>.crackastore.com
│
├── admin/
│   ├── (shell)/                  Everything with the sidebar (layout reads the session)
│   │   ├── page.tsx              Dashboard ........................ Figma 01
│   │   ├── dispatch/             Dispatch station ................. Figma 02
│   │   ├── get-started/          Onboarding checklist ............. Figma 06
│   │   ├── products/             Products list .................... Figma 07
│   │   │   ├── new/  [id]/       Add / edit product (shared product-form.tsx)
│   │   │   └── import/           Four-step CSV import
│   │   ├── orders/               Orders list
│   │   │   └── [id]/             Order detail ..................... Figma 08
│   │   ├── cod/                  COD ledger ....................... Figma 09
│   │   ├── customers/            Customers and return risk
│   │   ├── storefront/           Store pages list
│   │   │   └── pages/new/ [id]/  Add / edit content page
│   │   └── settings/
│   │       ├── store/            Profile, language, COD limits, delivery fee
│   │       ├── delivery/         Couriers and domain .............. Figma 10
│   │       ├── billing/          Plan and usage
│   │       └── payments/  team/  Placeholders
│   ├── storefront/[page]/        Storefront editor, full screen ... Figma 03. Edits any page: home, a
│   │                             content page (by slug), or the template-product / template-collection
│   │                             editor.tsx (shell, autosave, undo/redo, device preview), sections-panel.tsx
│   │                             (list, drag to reorder, add picker), block-settings.tsx (fields from the
│   │                             schema), theme-panel.tsx (ready-made themes, colours, fonts, buttons, inputs, logo + browser icon, cards, social),
│   │                             image-field.tsx (upload, crop focus point + zoom)
│   └── dispatch/labels/          Printable 4×6 shipping labels
│
├── sites/[host]/                 A store, reached through proxy.ts rewrites
│   ├── layout.tsx                lang/dir, store look (colours, fonts, corners) and the published
│   │                             announcement bar, header and footer for every store page
│   ├── page.tsx                  Store home (JSON blocks)
│   ├── products/[slug]/          Product page = the product template's sections around this product .. Figma 11
│   ├── collections/[slug]/       All, Sale or one collection = the collection template's sections
│   ├── search/                   Product search (runs in the browser over the cached catalog)
│   ├── cart/                     Cart ............................. Figma 12
│   ├── checkout/                 COD checkout ..................... Figma 04
│   ├── orders/[id]/              Order tracking ................... Figma 05
│   └── pages/[slug]/             Content pages (About, Returns…)
│
├── api/auth/[...all]/            Better Auth endpoints
├── api/health/                   Uptime check
└── media/[...key]/               Serves uploaded product images
```

Each screen keeps its interactive parts next to it as client components, e.g. `dispatch/dispatch-station.tsx`,
`products/products-table.tsx`, `settings/delivery/courier-card.tsx`. The `page.tsx` files are server components
that load data and pass it down.

### lib/ — logic

```
lib/
├── config.ts             Platform domains (ROOT_DOMAIN = crackastore.com, CNAME target, store hosts)
├── routing.ts            Pure host-routing rules used by proxy.ts
├── auth.ts               Re-exports the shared Better Auth instance (packages/auth: emails, sessions, rate limit)
├── auth-client.ts        Better Auth browser client
├── email.ts              Re-exports the shared email sender (packages/auth/src/email.ts: Resend + branded layout)
├── storage.ts            Image upload: sharp → WebP at 400/800/1200, local-disk driver
├── format.ts             Dates in Pakistan time, totals
├── phone.ts              Pakistani mobile number normalising
├── plans.ts              Plans and limits
├── rate-limit.ts         In-memory limiter (checkout)
│
├── data/                 Data access
│   ├── repository.ts     The Repository interface every screen reads through
│   ├── prisma-repository.ts  Postgres implementation (every query inside withTenant)
│   ├── tenant.ts         Resolve a store from a host; admin session → active store
│   ├── types.ts          View types shared by screens (Order, Product, Tenant…)
│   ├── couriers.ts       Courier city list, auto-pick rules, city matching
│   └── json.ts           Typed boundary for JSON columns
│
├── admin/                Server actions for the admin
│   ├── actions.ts        Orders (confirm, cancel), dispatch (book, scan, fix city), couriers, domains, disputes
│   ├── editor-actions.ts Storefront editor: save draft, publish, discard, upload images
│   ├── store-actions.ts  Create store, switch store
│   ├── settings-actions.ts  Store settings
│   └── page-actions.ts   Content pages
│
├── catalog/              Products
│   ├── product-input.ts  One validation path for the form and CSV (rupees → paisa)
│   ├── csv.ts            CSV parser, column auto-matching, import plan
│   └── actions.ts        Save/delete product, import products
│
├── storefront/           Shopper side
│   ├── data.ts           Cached reads ("use cache" + tags) for store, products, pages, menus
│   ├── cart.ts           Cookie cart
│   ├── actions.ts        Add to cart, update quantity, place order
│   ├── blocks.ts         JSON block types for store pages (15 section types)
│   ├── schema.ts         One definition per section: fields, defaults, labels. Drives validate.ts and
│   │                     the editor's settings panel, so adding a field is a one-place change.
│   │                     Also page kinds (home, content, product, collection): which sections each
│   │                     may add, and the template's required main section
│   ├── validate.ts       Rebuilds editor input field by field (no merchant code); upgrades old saves
│   ├── design.ts         Store-wide look: heading/body fonts, type scale, corners, buttons, inputs, logo sizes,
│   │                     browser icon, cards, social; STORE_THEMES (one-click looks); CSS variables + data attrs
│   │                     consumed by the [data-store-look] rules in app/globals.css
│   ├── catalog.ts        Collections, product sources, sorting, search, WhatsApp links (pure)
│   ├── editor-data.ts    Draft and published look for the editor
│   ├── richtext.ts       Safe Markdown subset → tree
│   ├── templates.ts      Starter theme and home page; default product and collection templates
│   └── delivery.ts       Delivery-time estimate by city
│
└── i18n/messages.ts      Storefront copy in English and Urdu
```

Tests for pure logic sit next to the file (`*.test.ts`).

### components/

```
components/
├── storefront/sections.tsx      Renders JSON blocks (live store and editor preview share it)
├── storefront/rich-text.tsx     Renders the rich-text tree
├── storefront/product-view.tsx  The product itself ("Product details" section of the product template)
├── storefront/product-grid.tsx  Collection grid with sort and in-stock filter ("Product grid" section)
├── storefront/product-card.tsx  Product tile used by grids, rows and related products
├── storefront/bag-count.tsx     Bag badge (readable cookie, so store pages stay cached)
├── storefront/skeletons.tsx     Placeholders while a store page streams in
├── storefront/social-icons.tsx  Instagram/Facebook/TikTok/YouTube glyphs
├── admin/account-menu.tsx       Store switcher and sign out
├── admin/auto-refresh.tsx       Refreshes dashboards every 10 s
├── admin/not-designed.tsx       Placeholder for screens not designed yet
├── product-media.tsx            Product photo or placeholder art
└── stripe-art.tsx               Woven-stripe placeholder artwork
```

### test/ and e2e/

- `test/ledger.test.ts`: ledger totals equal the settlement rows
- `test/repository-isolation.test.ts`: one store can't read another's data through the repository
- `e2e/*.e2e.mjs`: checkout, merchant, catalog, pages and onboarding suites; `e2e/login.mjs` shares one session

## apps/worker

```
apps/worker/src/
├── main.ts            Starts pg-boss, schedules jobs
├── sync.ts            Courier status sync: polls active shipments, rebuilds timelines
├── daily-summary.ts   Evening email to store owners who opted in
└── sync-once.ts       Run one sync by hand
```

## packages/ui

```
packages/ui/src/
├── styles/tokens.css      Brand tokens (colours, radii, shadows): the single source of truth
├── styles/index.css       Maps tokens into Tailwind; removes Tailwind's default palette; motion
├── components/            Button, Pill/StatusPill, CourierChip, Card, StatCard, Field, Toggle,
│                          Checkbox, Segmented, Chip, DataTable, PipelineBar, Timeline, Sidebar,
│                          PhoneFrame, Money, Meter, NavTabs, IconButton, QuantityStepper, RadioCard, Brand
├── lib/money.ts           formatMoney: the only place paisa becomes text
├── lib/store-theme.ts     Merchant theme → --store-* CSS variables (hex only)
└── index.ts               Public exports
```

## packages/db

```
packages/db/
├── prisma/schema.prisma   All tables
├── prisma/migrations/     Includes 20261130230100_rls (app role + tenant_isolation policies)
├── prisma/seed.ts         Dev seed: two demo stores, demo login
├── prisma.config.ts       Migrations use the owner connection
├── scripts/setup-dev-role.ts  Gives the app role a password locally
├── src/client.ts          prisma() and withTenant() (sets the store per transaction)
├── src/crypto.ts          AES-256-GCM for courier keys
└── test/                  RLS and encryption tests
```

Tables, grouped:

| Group | Tables | RLS |
| --- | --- | --- |
| Auth (Better Auth) | `user`, `session`, `account`, `verification` | No (global) |
| Stores | `tenants`, `memberships`, `domains` | No (looked up before a store is known) |
| Catalog | `products` | Yes |
| Orders | `orders`, `order_lines`, `shipment_events`, `carts`, `cart_lines` | Yes |
| Couriers | `courier_accounts`, `city_mappings`, `scan_events` | Yes |
| Money | `settlement_batches`, `disputes`, `dispute_parcels` | Yes |
| Storefront | `store_pages` | Yes |

## packages/couriers

```
packages/couriers/src/
├── types.ts         CourierAdapter contract: book, track, cancel, verify
├── status-maps.ts   Each courier's status text → our seven shipment states
├── adapters.ts      createAdapter() + the sandbox transport (live HTTP transports plug in here)
└── index.ts
```

## How a request flows

**A shopper opens `noortextiles.crackastore.com/products/shawl`**
1. `proxy.ts` sees a store host and rewrites to `/sites/noortextiles.crackastore.com/products/shawl`.
2. `sites/[host]/layout.tsx` and the page call `lib/storefront/data.ts`, which finds the store by host and reads
   its products inside `withTenant`, cached by tag.
3. Sections render from `packages/ui` components with the store's theme colours.

**A merchant books parcels in Dispatch**
1. `admin/(shell)/layout.tsx` reads the session; `lib/data/tenant.ts` picks the active store.
2. `dispatch-station.tsx` calls `bookParcels()` in `lib/admin/actions.ts`.
3. The action decrypts the courier key, calls the adapter from `packages/couriers`, and updates orders and
   shipment events, all inside `withTenant`, so row-level security limits it to that store.
4. Later, `apps/worker/src/sync.ts` polls the courier and moves the parcel along.

## Where to change things

| To change… | Edit |
| --- | --- |
| Domain names | `ROOT_DOMAIN` in env files; defaults in `apps/web/lib/config.ts` |
| Brand colours, radii, type | `packages/ui/src/styles/tokens.css` and `index.css` |
| A shared component | `packages/ui/src/components/` |
| A table or column | `packages/db/prisma/schema.prisma`, then `pnpm --filter @crackastore/db exec prisma migrate dev` |
| What an admin screen shows | Its `page.tsx` + `lib/data/prisma-repository.ts` |
| What an admin button does | `lib/admin/*-actions.ts` or `lib/catalog/actions.ts` |
| Store page sections | Type in `lib/storefront/blocks.ts`, fields and defaults in `schema.ts`, rendering in `components/storefront/sections.tsx`. The editor and validation pick up the fields automatically |
| Store-wide look (themes, fonts, buttons, inputs…) | `lib/storefront/design.ts`, `app/admin/storefront/[page]/theme-panel.tsx`, `app/globals.css` |
| Add a store font | `app/fonts-store.ts` (next/font, variable `--font-s-<key>`) + `STORE_FONTS` in `lib/storefront/design.ts` |
| Storefront wording (English/Urdu) | `lib/i18n/messages.ts` |
| Courier integration | `packages/couriers/src/` |
| Plans and limits | `lib/plans.ts` |
| Background jobs | `apps/worker/src/main.ts` |
