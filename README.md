# Wapas

Commerce platform for Pakistani small sellers, focused on reducing Cash-on-Delivery returns.

> Other tools confirm the order. We make sure the cash comes back.

## What this is

Wapas is a central commerce system for products, orders, customers, and inventory. Orders can come from WhatsApp (primary) or an optional website storefront.

This repository currently includes **Foundation + WhatsApp / Evolution API integration** (connect, QR, webhook, message storage, dashboard UI). AI agent / MCP tool calling is not included yet.

## Stack

- Turborepo + npm workspaces
- Next.js App Router (`apps/dashboard`)
- Neon PostgreSQL + Prisma (`packages/database`)
- Shared types/utilities (`packages/shared`)
- Evolution API v2.3.7 via Docker (`services/evolution`) — deploy separately from Next.js
- Fake cookie-based auth (no OTP / OAuth yet)

## Repository layout

```text
apps/dashboard         Next.js seller dashboard + WhatsApp APIs/UI
packages/database      Prisma schema + Neon client
packages/shared        Shared types and helpers
services/evolution     Evolution API Docker stack (WhatsApp gateway)
```

## Prerequisites

- Node.js 22.12+ (Node 24 works)
- npm 10+
- A Neon PostgreSQL project
- Docker Engine + Compose v2 (for Evolution / WhatsApp)

## Local setup

### 1. Install dependencies

```bash
npm install
```

### 2. Configure root env

```bash
cp .env.example .env
```

| Variable | Purpose |
|----------|---------|
| `DATABASE_URL` | Neon **pooled** connection (app runtime) |
| `DIRECT_URL` | Neon **direct** connection (migrations) |
| `AUTH_EMAIL` / `AUTH_PASSWORD` / `AUTH_SECRET` | Fake login |
| `EVOLUTION_API_URL` | Evolution base URL (local: `http://localhost:8080`) |
| `EVOLUTION_API_KEY` | Must match `AUTHENTICATION_API_KEY` in Evolution `.env` |
| `WEBHOOK_URL` | URL Evolution POSTs to (see below) |
| `WEBHOOK_SECRET` | Shared secret; Evolution sends header `x-wapas-webhook-secret` |

Local webhook URL (Docker Evolution → Next on the host):

```bash
WEBHOOK_URL=http://host.docker.internal:3000/api/webhooks/evolution
```

If that fails on your machine, expose Next with a tunnel (Cloudflare Tunnel / ngrok) and set `WEBHOOK_URL` to the public HTTPS URL ending in `/api/webhooks/evolution`.

### 3. Start Evolution API

```bash
cd services/evolution
cp .env.example .env
# Set AUTHENTICATION_API_KEY (same as EVOLUTION_API_KEY) and POSTGRES_PASSWORD
docker compose up -d
curl -s http://localhost:8080
```

Details: [services/evolution/README.md](services/evolution/README.md).

### 4. Generate Prisma Client and push schema

From the repo root:

```bash
npm run db:generate
npm run db:push
# or: npm run db:migrate
```

This creates WhatsApp models (`WhatsAppInstance`, `ChatSession`, `Message`) plus core commerce tables.

### 5. Start the dashboard

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and sign in with `AUTH_EMAIL` / `AUTH_PASSWORD`.

### 6. Connect WhatsApp

1. Open **WhatsApp** in the sidebar (`/whatsapp`).
2. Enter an **admin phone** (country code, e.g. `923001234567`) — only this number is treated as admin for future tool calling.
3. Click **Create instance**, then **Generate QR** if needed.
4. On your phone: WhatsApp → Linked devices → Link a device → scan the QR.
5. Status should move to **Connected**. Incoming chats appear under **Recent messages**.
6. Inbound text currently gets a stub reply: `Message received` (AI comes later).

**Admin vs customer:** messages from `adminPhone` are tagged `admin`; everyone else is `customer`. Both are stored in Neon.

## Evolution deploy on AWS (separate from Next.js)

Evolution and the dashboard are **independent** deployables:

| Piece | Typical host |
|-------|----------------|
| Next.js dashboard | Vercel / App Runner / ECS |
| Evolution stack | EC2 + Docker Compose, or ECS/Fargate |

1. Deploy `services/evolution` on AWS with HTTPS in front of port **8080**.
2. Set Evolution `SERVER_URL` to that public API URL.
3. In the dashboard env:
   - `EVOLUTION_API_URL=https://evolution.yourdomain.com`
   - `EVOLUTION_API_KEY=<same as AUTHENTICATION_API_KEY>`
   - `WEBHOOK_URL=https://app.yourdomain.com/api/webhooks/evolution`
   - `WEBHOOK_SECRET=<strong secret>`
4. Do not expose Evolution Postgres/Redis publicly. Prefer security groups / Secrets Manager for keys.

More detail: [services/evolution/README.md](services/evolution/README.md).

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

### Webhook (Evolution → dashboard)

Evolution **POSTs** to our app (`WEBHOOK_URL`), not an Evolution path:

- URL: `POST /api/webhooks/evolution`
- Header: `x-wapas-webhook-secret: <WEBHOOK_SECRET>`
- Events we subscribe to: `QRCODE_UPDATED`, `CONNECTION_UPDATE`, `MESSAGES_UPSERT`

## WhatsApp API surface (dashboard)

These are **our** Next.js routes. They call Evolution for you. Authenticated with the session cookie, except the webhook.

| Method | Path | Purpose |
|--------|------|---------|
| `GET` / `POST` / `PATCH` | `/api/whatsapp/instance` | Status / create / update admin phone |
| `GET` | `/api/whatsapp/instance/qr` | Refresh QR via Evolution connect |
| `POST` | `/api/whatsapp/instance/connect` | Reconnect + QR |
| `GET` | `/api/whatsapp/messages` | Recent messages from our DB |
| `POST` | `/api/whatsapp/messages/send` | Send text |
| `GET` | `/api/whatsapp/sessions` | Chat sessions |
| `POST` | `/api/webhooks/evolution` | Evolution events (`x-wapas-webhook-secret`) |

Webhook events handled: `QRCODE_UPDATED`, `CONNECTION_UPDATE`, `MESSAGES_UPSERT`.

## Current phase status

**Foundation + WhatsApp (Evolution)**

Included:

- Monorepo with Turborepo + npm workspaces
- Core Prisma schema (User, Store, Product, ProductVariant, Customer, Order, OrderItem, Supplier)
- WhatsApp models (WhatsAppInstance, ChatSession, Message) — one Store per User
- Evolution Docker stack (`services/evolution`, v2.3.7)
- Typed Evolution client + WhatsApp API routes
- Secure webhook with logging, role tagging, stub auto-reply
- Dashboard WhatsApp page (status, admin phone, QR, recent messages)
- Fake auth + protected routes
- Placeholder pages for Orders, Products, Dispatch, Tracking, Customers, Settings

Explicitly **not** included yet:

- AI agent / MCP tool calling (admin commands → analytics, inventory, etc.)
- Order create / confirm flows over WhatsApp
- Storefront deployment
- Real authentication (OTP, OAuth, password hashing flows)
- Order / product CRUD beyond empty shells
- Inventory ledger, purchase orders, courier integrations
