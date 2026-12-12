<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Project rules

## What we are building
An all-in-one commerce platform for small online sellers in Pakistan.

Core problem: almost all orders are Cash on Delivery. Many parcels return because of fake orders, wrong addresses,
or customers not available. Sellers lose money on shipping both ways.

Main value: "Other tools confirm the order. We make sure the cash comes back."

## Architecture
- Monorepo: pnpm workspaces + Turborepo. Apps in `apps/`, shared code in `packages/`.
- Apps, each deployed separately:
  - `apps/web` — Karobar platform: merchant admin, storefronts, sign-in (the source of truth for products, orders,
    customers, inventory). `apps/worker` runs its background jobs.
  - `apps/whatsapp` — WhatsApp gateway (Evolution API). WhatsApp is the main control channel: the admin will control
    the business by messaging the bot (tool calling / MCP later).
  - `apps/autoPost` — Social Sync (Karobar Social): Instagram posts from the store catalogue.
  - `services/evolution` — Evolution API Docker stack, with its own separate database.
- ONE database for all apps: `packages/db` (Prisma + Neon PostgreSQL). Every store table has `tenantId` and
  row-level security; query store data only inside `withTenant()`. New tables get an RLS policy in their migration.
- ONE sign-in for all apps: `packages/auth` (Better Auth). Only `apps/web` has sign-in screens; other apps redirect
  there with `?next=` and use `requireAppContext()` / `loadAppContext()`.
- ONE env file: root `.env` loaded by `packages/env`; documented in `.env.example`. Don't add per-app env copies.
- Schema changes: edit `packages/db/prisma/schema.prisma`, create a migration in `packages/db/prisma/migrations`,
  run it once with `pnpm db:migrate`. Never edit an applied migration.

## Development principles
- Quality over speed. Build proper working features.
- Do not assume. If something is unclear, ask before implementing.
- Keep the shared database schema clean and well-structured.
- Prefer clear, maintainable code over quick hacks.
- All modules must share the same products, orders, and inventory.
- WhatsApp bot will control the system through tool calling later. Design data models with this in mind.
