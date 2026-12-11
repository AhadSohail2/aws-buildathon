# Supply Chain (apps/supply-chain)

Restock from suppliers over WhatsApp. When a product runs low, the app drafts a request for quotes (RFQ). After the
owner approves, it asks every linked supplier for a price in their own language. It then reads their replies,
negotiates within the owner's limits, compares landed totals, and drafts a purchase order (PO) for the owner to
approve. AI agents can do the same work through an MCP server, but they can only read and draft: they cannot approve,
message a supplier or place an order.

**It works without the Store.** The app keeps its own products and stock. Linking it to the Store (Settings → Link to
my Store) is optional. When linked:

- Low stock in the Store drafts an RFQ here.
- A received order adds stock to the Store.

Runs on `:3002` and shares the platform's database and sign-in.

## How it is built

```
lib/supply/        all business logic, every function scoped by merchantId
  suppliers, products, rfq, quotes, negotiation, compare, purchaseOrders, approvals,
  inbound, parser, lowStock, gateway, store, apiKeys, demo, messages, present
app/api/supply/    REST routes (thin): session, API key or internal secret
app/supply-actions.ts  server actions for the dashboard (thin)
lib/mcp/server.ts  MCP tools and resources (thin), served at /api/mcp
app/(shell)/       dashboard pages
```

- **Approvals.** Sending an RFQ (`send_rfq`) and placing an order (`place_order`) each need the owner's approval.
  The owner approves on the Approvals page, or by replying `1` (approve) or `2` (reject) on WhatsApp. API keys get
  `403` on every approve or decide route.
- **WhatsApp** goes only through the gateway in `apps/whatsapp`: `POST {WHATSAPP_GATEWAY_URL}/messages`.
  - Supplier replies come back to `POST /api/supply/inbound` (header `x-gateway-secret`).
  - Replies are deduplicated by `messageId`, saved, and processed after the response is sent (`after()`).
- **Reply parsing** is rule-based (no LLM). It reads English, Roman Urdu and Urdu prices ("790", "Rs 790/pc",
  "۷۹۰"), delivery days, delivery charges, "final" and refusals. When a reply has no price, it asks the supplier one
  clarifying question.
- **Negotiation.** The app counters quotes above the target price, up to the RFQ's round limit. It never offers more
  than the max price, and it never accepts a quote on the owner's behalf.
- **Money** is stored in paisa. The API and MCP take and return rupees.
- **Every action is logged** as a `SupplyEvent` with its source: `dashboard`, `api`, `mcp`, `gateway` or `system`.

## Set up

1. Apply the migration once, from the repo root: `pnpm db:migrate`. It adds the supply tables and the ChatSession
   routing columns.
2. Add these to the root `.env`:

| Variable | Used by | What it is |
| --- | --- | --- |
| `INTERNAL_API_SECRET` | supply-chain, whatsapp, web | Shared secret for app-to-app calls (`x-gateway-secret` / `x-internal-secret`). Same value in all three. |
| `SUPPLY_WHATSAPP_MODE` | supply-chain | `simulate` (default): messages are recorded, not sent, and the RFQ page has a "simulate a supplier reply" box. `gateway`: messages are sent through `apps/whatsapp`. |
| `WHATSAPP_GATEWAY_URL` | supply-chain | Optional. Defaults to `{WHATSAPP_APP_URL}/api/gateway`. |
| `STORE_URL` | supply-chain | Optional. Defaults to the platform URL. |
| `SUPPLY_CHAIN_APP_URL` | whatsapp, web | Where to forward supplier replies and low-stock events. |
| `CRON_SECRET` | supply-chain | Protects `GET /api/supply/cron/expire`, which closes RFQs past their deadline. Run it every minute (e.g. a Vercel cron). Pages also close expired RFQs when they are opened. |

3. Run the app: `pnpm dev:supply-chain`. Then sign in through the platform on `:3000`.

## Demo (under 2 minutes)

**In the browser:**

1. Overview → **Load demo data**. This adds 4 suppliers and "Blue lawn kameez, medium" (stock 3, alert at 10).
2. Click **Draft RFQ** on the low-stock card, then **Approve**. The quote requests go out in Roman Urdu, English and
   Urdu.
3. Type replies in the "Simulate a supplier reply" box, for example:
   - Ali Traders: `bhai 790 final hai, 3 din mein delivery, delivery 1000`
   - Bilal Fabrics: `850 ka rate hai, 5 din`. The app counters at Rs 790.
4. Open **Compare quotes**, choose the recommended quote, approve the PO, then mark it **Received**. Stock goes up
   by 200.

**From the command line** (the app must be running):

```bash
cd apps/supply-chain
# Seed one store: 1-minute quote window; prints an API key once
DATABASE_URL=... npx tsx scripts/seed-demo.ts --store noortextiles --window 1 --api-key
# Run the whole flow over HTTP:
#   stock-low event → approve → four supplier personas reply → deadline → compare → decide via API key → approve → confirm
SUPPLY_APP_URL=http://localhost:3002 INTERNAL_API_SECRET=... SUPPLY_API_KEY=ck_live_... pnpm simulate
```

The simulator's suppliers:

- **Ali Traders** replies quickly with a final price.
- **Bilal Fabrics** negotiates.
- **Karachi Lawn House** declines.
- **Madina Cloth House** never replies.

A local run takes about 70 seconds. `pnpm simulate --replies-only --rfq <id>` only sends the replies to an RFQ you
approved yourself.

## MCP server

**Connecting:**

- **URL:** `{SUPPLY_CHAIN_APP_URL}/api/mcp` (Streamable HTTP, stateless).
- **Auth:** `Authorization: Bearer ck_live_…`. Create keys on **API keys & MCP**. The full key is shown once, and only
  its hash is stored.
- Calls with no key, or a wrong key, get `401`.

```bash
npx @modelcontextprotocol/inspector --cli http://localhost:3002/api/mcp --transport http \
  --header "Authorization: Bearer ck_live_..." --method tools/list
```

**Tools:**

- **Read:** `list_suppliers`, `get_supplier`, `list_rfqs`, `get_rfq_status`, `compare_quotes`, `list_purchase_orders`,
  `get_low_stock_products`.
- **Draft:** `add_supplier`, `create_rfq_draft`, `request_order_approval`, `cancel_rfq`.
- Drafts never message a supplier. They create an approval for the owner.
- Every call is logged with `source: mcp`.

**Resources:** `supply://suppliers` and `supply://rfq/{id}`.

## REST API

The routes below accept a dashboard session or `Authorization: Bearer <API key>`. The exceptions are marked.

| Route | |
| --- | --- |
| `GET/POST /api/supply/suppliers`, `GET/PATCH/DELETE /api/supply/suppliers/:id` | +92 numbers validated |
| `POST /api/supply/suppliers/import` | CSV: `name,phone,city,categories[,language]` (categories split by `;` or `|`) |
| `GET/POST /api/supply/products`, `GET /api/supply/low-stock` | |
| `GET/POST /api/supply/rfqs`, `GET /api/supply/rfqs/:id`, `POST …/cancel`, `GET …/compare` | |
| `POST /api/supply/rfqs/:id/decide` `{quoteId}` | Drafts the PO and creates a `place_order` approval |
| `GET /api/supply/approvals`, `POST /api/supply/approvals/:id/decide` | Decide: session, or the gateway secret. Never an API key. |
| `GET /api/supply/purchase-orders`, `PATCH …/:id/status` | When an order is `received`, the Store is notified |
| `POST /api/supply/inbound` | Gateway only (`x-gateway-secret`) |
| `POST /api/supply/events/stock-low` | Store (internal secret), an API key, or a session |
| `GET /api/supply/cron/expire` | `CRON_SECRET` |

## Tests

```bash
pnpm --filter @crackastore/supply-chain test     # unit tests: parser, negotiation, compare, schemas
# Integration flow against a local database only (refuses to run against a non-localhost DATABASE_URL):
SUPPLY_INTEGRATION=1 DATABASE_URL=postgresql://…@localhost:5433/… pnpm --filter @crackastore/supply-chain test
```

## Roadmap (out of scope for now)

- Payments to suppliers
- Supplier invoices and reconciliation
- Supplier ratings (on-time delivery, price history)
- Split orders across several suppliers
- An LLM fallback for replies the rule-based parser can't read
