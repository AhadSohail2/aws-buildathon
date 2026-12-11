# Evolution API (WhatsApp gateway)

Standalone Docker stack for [Evolution API](https://github.com/EvolutionAPI/evolution-api) **v2.3.7**. Deploy this **separately** from the Next.js dashboard (e.g. EC2 / ECS on AWS). The dashboard talks to Evolution over HTTP and receives webhooks.

Wapas business data (instances linked to stores, admin phone, chat sessions, messages) is stored in **Neon** by the dashboard. Evolution’s own Postgres/Redis are only for the gateway’s session engine.

## What runs

| Service | Image | Role |
|---------|--------|------|
| `evolution-api` | `evoapicloud/evolution-api:v2.3.7` | WhatsApp Baileys API (port **8080**) |
| `evolution-postgres` | `postgres:15.20` | Evolution’s own DB |
| `evolution-redis` | `redis:7.4.12` | Cache |

Session files persist in the `evolution_instances` Docker volume.

Global webhooks are **disabled**. The dashboard registers a **per-instance** webhook on create/connect with events:

- `QRCODE_UPDATED`
- `CONNECTION_UPDATE`
- `MESSAGES_UPSERT`

Header sent by Evolution: `x-wapas-webhook-secret: <WEBHOOK_SECRET>`.

## Local start

Prerequisites: Docker Engine + Compose v2.

```bash
cd services/evolution
cp .env.example .env
# Edit AUTHENTICATION_API_KEY and POSTGRES_PASSWORD
docker compose up -d
docker compose ps
docker compose logs -f evolution-api
```

Wait until the API listens on **8080**:

```bash
curl -s http://localhost:8080
```

You should see welcome JSON including the Evolution version.

Stop (keep volumes):

```bash
docker compose down
```

Wipe sessions and Evolution DB:

```bash
docker compose down -v
```

## Wire to the dashboard

In the **repo root** `.env`:

| Variable | Example (local) |
|----------|-----------------|
| `EVOLUTION_API_URL` | `http://localhost:8080` |
| `EVOLUTION_API_KEY` | **same** as `AUTHENTICATION_API_KEY` in this folder’s `.env` |
| `WEBHOOK_URL` | `http://host.docker.internal:3000/api/webhooks/evolution` |
| `WEBHOOK_SECRET` | long random string (dashboard verifies this) |

Notes:

- Start the dashboard with `npm run dev` (port 3000) **before** or while testing QR/webhooks.
- Compose sets `extra_hosts: host.docker.internal:host-gateway` so the Evolution container can reach Next on the host.
- If webhooks never arrive, use a public tunnel and set `WEBHOOK_URL` to that HTTPS URL.
- After changing `WEBHOOK_URL` / secret, recreate the instance or use **Generate QR** in the UI (re-applies webhook settings).

## Recommended local order

1. `docker compose up -d` here
2. Root: `npm install` → `npm run db:generate` → `npm run db:push` → `npm run dev`
3. Dashboard → **WhatsApp** → create instance with admin phone → scan QR
4. Send a test message to the linked WhatsApp number; check **Recent messages** and Evolution/dashboard logs

## AWS deploy (separate from Next.js)

1. Copy this folder to an EC2 host (or convert the three services to ECS/Fargate task definitions).
2. Put a reverse proxy / ALB with **HTTPS** in front of port 8080.
3. Set in this service’s `.env`:
   - `SERVER_URL=https://evolution.yourdomain.com`
   - Strong `AUTHENTICATION_API_KEY` and `POSTGRES_PASSWORD`
4. Point the dashboard (wherever it is hosted) at:
   - `EVOLUTION_API_URL=https://evolution.yourdomain.com`
   - `EVOLUTION_API_KEY=<same key>`
   - `WEBHOOK_URL=https://app.yourdomain.com/api/webhooks/evolution`
   - `WEBHOOK_SECRET=<same secret as dashboard>`
5. Security:
   - Do **not** expose Postgres or Redis publicly
   - Prefer security-group allowlists for the API if possible
   - Store keys in SSM Parameter Store / Secrets Manager

Evolution and Next.js scale and restart independently; only the HTTP URL and webhook URL need to stay in sync.

## Useful commands

```bash
docker compose logs -f evolution-api
docker compose restart evolution-api
docker compose ps
```

## Troubleshooting

| Symptom | Check |
|---------|--------|
| `curl localhost:8080` fails | `docker compose ps` / logs; wait for migrations on first boot |
| QR never appears | Dashboard can reach `EVOLUTION_API_URL`; API key matches |
| Webhook 401 | `WEBHOOK_SECRET` matches; header `x-wapas-webhook-secret` |
| Webhook never hits Next | `WEBHOOK_URL` reachable from the container; try a tunnel |
| Instance already exists | UI create path reuses Evolution instance + re-sets webhook |
