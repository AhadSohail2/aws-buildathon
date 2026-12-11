# Evolution API (WhatsApp gateway)

Standalone Docker stack for [Evolution API](https://github.com/EvolutionAPI/evolution-api) **v2.3.7**. Deploy this **separately** from the Next.js apps (e.g. EC2 / ECS on AWS). The WhatsApp app (`apps/whatsapp`) talks to Evolution over HTTP and receives webhooks.

Wapas business data (instances linked to stores, admin phone, chat sessions, messages) is stored in the shared **Neon** database by `apps/whatsapp`. Evolution keeps its **own separate** Postgres/Redis (this compose stack) for the gateway’s session engine — it never uses the shared database.

## What runs

| Service | Image | Role |
|---------|--------|------|
| `evolution-api` | `evoapicloud/evolution-api:v2.3.7` | WhatsApp Baileys API (port **8080**) |
| `evolution-postgres` | `postgres:15.20` | Evolution’s own DB |
| `evolution-redis` | `redis:7.4.12` | Cache |

Session files persist in the `evolution_instances` Docker volume.

Global webhooks are **disabled**. The WhatsApp app registers a **per-instance** webhook on create/connect with events:

- `QRCODE_UPDATED`
- `CONNECTION_UPDATE`
- `MESSAGES_UPSERT`

Header sent by Evolution: `x-wapas-webhook-secret: <EVOLUTION_WEBHOOK_SECRET>`.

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

## Wire to the WhatsApp app (apps/whatsapp)

In the **repo root** `.env`:

| Variable | Example (local) |
|----------|-----------------|
| `EVOLUTION_API_URL` | `http://localhost:8080` |
| `EVOLUTION_API_KEY` | **same** as `AUTHENTICATION_API_KEY` in this folder’s `.env` |
| `EVOLUTION_WEBHOOK_URL` | `http://host.docker.internal:3001/api/webhooks/evolution` |
| `EVOLUTION_WEBHOOK_SECRET` | long random string (the WhatsApp app verifies this) |

Notes:

- Start the WhatsApp app with `pnpm dev:whatsapp` (port 3001) **before** or while testing QR/webhooks.
- Compose sets `extra_hosts: host.docker.internal:host-gateway` so the Evolution container can reach Next on the host.
- If webhooks never arrive, use a public tunnel and set `EVOLUTION_WEBHOOK_URL` to that HTTPS URL.
- After changing `EVOLUTION_WEBHOOK_URL` / secret, recreate the instance or use **Generate QR** in the UI (re-applies webhook settings).

## Recommended local order

1. `docker compose up -d` here
2. Root: `pnpm install` → `pnpm db:migrate` → `pnpm dev:web` and `pnpm dev:whatsapp`
3. Sign in on the platform (http://localhost:3000), open http://localhost:3001 → **WhatsApp** → create instance with admin phone → scan QR
4. Send a test message to the linked WhatsApp number; check **Recent messages** and Evolution / WhatsApp app logs

## AWS deploy (separate from Next.js)

1. Copy this folder to an EC2 host (or convert the three services to ECS/Fargate task definitions).
2. Put a reverse proxy / ALB with **HTTPS** in front of port 8080.
3. Set in this service’s `.env`:
   - `SERVER_URL=https://evolution.yourdomain.com`
   - Strong `AUTHENTICATION_API_KEY` and `POSTGRES_PASSWORD`
4. Point the WhatsApp app (apps/whatsapp, wherever it is hosted) at:
   - `EVOLUTION_API_URL=https://evolution.yourdomain.com`
   - `EVOLUTION_API_KEY=<same key>`
   - `EVOLUTION_WEBHOOK_URL=https://whatsapp.yourdomain.com/api/webhooks/evolution`
   - `EVOLUTION_WEBHOOK_SECRET=<long random secret>`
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
| QR never appears | The WhatsApp app can reach `EVOLUTION_API_URL`; API key matches |
| Webhook 401 | `EVOLUTION_WEBHOOK_SECRET` matches; header `x-wapas-webhook-secret` |
| Webhook never hits Next | `EVOLUTION_WEBHOOK_URL` reachable from the container; try a tunnel |
| Instance already exists | UI create path reuses Evolution instance + re-sets webhook |
