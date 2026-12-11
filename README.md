# Wapas

Commerce platform for Pakistani small sellers, focused on reducing Cash-on-Delivery returns.

> Other tools confirm the order. We make sure the cash comes back.

## What this is

Wapas is a central commerce system for products, orders, customers, and inventory. Orders can come from WhatsApp (primary) or an optional website storefront. This repository currently ships **Phase 0 – Foundation** only.

## Stack

- Turborepo + pnpm workspaces
- Next.js App Router (`apps/dashboard`)
- Neon PostgreSQL
- Prisma (`packages/database`)
- Shared types/utilities (`packages/shared`)
- Fake cookie-based auth (no OTP / OAuth yet)

## Repository layout

```text
apps/dashboard       Next.js seller dashboard
packages/database    Prisma schema + Neon client
packages/shared      Shared types and helpers
```

## Prerequisites

- Node.js 22.12+ (Node 24 works)
- pnpm 9+
- A Neon PostgreSQL project

## Local setup

1. Install dependencies:

```bash
pnpm install
```

2. Copy env and fill in Neon + auth values:

```bash
cp .env.example .env
```

Set:

- `DATABASE_URL` — Neon **pooled** connection string
- `DIRECT_URL` — Neon **direct** connection string (for migrations)
- `AUTH_EMAIL` / `AUTH_PASSWORD` / `AUTH_SECRET` — fake login credentials

3. Generate Prisma Client:

```bash
pnpm db:generate
```

4. Push or migrate the schema to Neon:

```bash
pnpm db:push
# or
pnpm db:migrate
```

5. Start the dashboard:

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) and sign in with the credentials from `.env`.

## Current phase status

**Phase 0 – Foundation (in progress / complete for scaffold)**

Included:

- Monorepo with Turborepo + pnpm
- Core Prisma schema (User, Store, Product, ProductVariant, Customer, Order, OrderItem, Supplier)
- Shared Prisma client export from `@wapas/database`
- Dashboard shell with sidebar navigation
- Fake auth + protected routes
- Placeholder pages for Orders, Products, Dispatch, Tracking, Customers, Settings

Explicitly **not** included yet:

- Real WhatsApp / Evolution API / MCP bot tooling
- Storefront deployment
- Real authentication (OTP, OAuth, password hashing flows)
- Order / product CRUD beyond empty shells
- Inventory ledger, purchase orders, courier integrations
