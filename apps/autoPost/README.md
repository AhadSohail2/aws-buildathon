This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Team Handoff: Deploying AutoPost 2.0

Karobar Social Sync (`@crackastore/social`, port 3003) turns a store's product listings into branded Instagram posts and publishes them on a schedule. Sign-in is the same Karobar account as the platform (`SOCIAL_APP_URL` + `BETTER_AUTH_URL`). This section is everything needed to deploy it. It contains **no secret values**: get keys privately from the team.

### What's new on autopost2.0

- **Instagram connect uses Meta's Unified Login** (Facebook Login for Business with `config_id`). The connected account is read from the system-user token's assigned Instagram accounts.
- **AI switched to Google Gemini.** Text (captions, brand analysis) works. Gemini image generation needs billing, so posts use the **product's own photo + a server-rendered branded template** (satori + sharp). If AI image generation fails in AI Studio, a branded template card is used instead.
- **Products page → auto-drafts → scheduled auto-publish.** Products come from the Store app (or a demo catalog). A Trigger.dev job drafts a post for each new product; scheduled posts are published automatically by Trigger.dev.
- **Image proxy at `/api/media`.** The app loads S3 images through its own server (works on networks that block S3). Instagram still gets the direct public S3 URL when publishing.

### 1. Vercel environment variables

Set these in Vercel → Project → Settings → Environment Variables (Production). Use **freshly rotated AWS and Gemini keys**, sent privately.

| Variable | Notes |
| --- | --- |
| `DATABASE_URL` | Neon pooled connection string. |
| `BETTER_AUTH_SECRET` | Random secret for sessions. |
| `BETTER_AUTH_URL` | Must be the Vercel URL: `https://auto-post-a573-zeta.vercel.app` |
| `NEXT_PUBLIC_APP_URL` | Must be the Vercel URL: `https://auto-post-a573-zeta.vercel.app` |
| `ENCRYPTION_KEY` | 64 hex chars. Use the **same value** as wherever the existing Instagram connection was made, or stored tokens can't be decrypted (just reconnect Instagram if it changes). |
| `AI_PROVIDER` | `gemini` |
| `GEMINI_API_KEY` | Rotated Google AI Studio key. |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Rotated IAM key with `s3:PutObject` and `s3:GetObject` on the bucket. |
| `AWS_REGION` | `ap-southeast-1` |
| `AWS_S3_BUCKET` | `autopost-media-kaif` |
| `INSTAGRAM_APP_ID` | Meta app ID. |
| `INSTAGRAM_APP_SECRET` | Meta app secret. |
| `INSTAGRAM_LOGIN_CONFIG_ID` | Unified Login configuration ID. |
| `INSTAGRAM_WEBHOOK_VERIFY_TOKEN` | Any random string (only if Meta webhooks are configured). |
| `TRIGGER_PROJECT_REF` | `proj_lqaqtiexpkesurjvoawk` |
| `TRIGGER_SECRET_KEY` | Trigger.dev **Production** secret key (`tr_prod_...`). |
| `RESEND_API_KEY` | Needed for emails (see Known gaps). |
| `STORE_PRODUCTS_URL`, `STORE_API_KEY` | Optional: the Store app's products API. Without it, the demo catalog is used. |
| `STORE_WHATSAPP_NUMBER` | Optional: shown on product posts under "Order on WhatsApp". |
| `GEMINI_TEXT_MODEL`, `GEMINI_IMAGE_MODEL`, `OPENAI_API_KEY`, `LINKEDIN_SCRAPER_API_URL`, `LINKEDIN_SCRAPER_API_KEY` | Optional / not used in the current setup. |

### 2. Database (Neon)

The tables already exist in Neon, and `autopost2.0` adds no new migrations, so **no migration command is needed**. If a future change adds a migration, run `npx prisma migrate deploy` once with `DATABASE_URL` pointing at Neon. The Prisma client is generated automatically on install (`postinstall`).

### 3. Meta app

- App ID `1175365855142728`, Unified Login configuration `4669577119986515`.
- Register the Vercel callback as a valid OAuth redirect URI (Facebook Login for Business → Settings): `https://auto-post-a573-zeta.vercel.app/api/instagram/callback`. Also add `auto-post-a573-zeta.vercel.app` under App settings → Basic → App domains.
- The app is in **development mode**: only people added as app testers/roles can connect.
- Demo account: **karobaar.demo**, linked to the "Karobaar Demo" Facebook Page and business portfolio.
- Going public requires **business verification + App Review** for the Instagram permissions.

### 4. S3

- Bucket `autopost-media-kaif` in `ap-southeast-1`. The bucket policy is **public-read for objects** (Instagram downloads images from their S3 URL).
- Add `https://auto-post-a573-zeta.vercel.app` to the bucket's CORS `AllowedOrigins` (the browser uploads logos and post images directly with pre-signed URLs). See the CORS example under [Deploying to Vercel](#deploying-to-vercel).

### 5. Trigger.dev

Project ref `proj_lqaqtiexpkesurjvoawk`. Background jobs run on Trigger.dev, not Vercel.

1. `npx trigger.dev@latest login`, then `npx trigger.dev@latest deploy`.
2. In Trigger.dev → **Production** → Environment Variables, add the same variables as Vercel (jobs don't see Vercel's variables).
3. Put the **Production** secret key in Vercel as `TRIGGER_SECRET_KEY`.
4. Free credits require card verification on the Trigger.dev account.

| Job | Schedule | What it does |
| --- | --- | --- |
| `publish-due` | Every minute | Publishes approved posts whose scheduled time has arrived. |
| `product-drafts` | Every 10 minutes | Creates a draft post for each store product that has none yet. |
| `daily-check` | Every hour | Missed-post detection: generates and routes a post when a schedule slot was missed. |
| `approval-timer` | Delayed, per post | Auto-posts when an approval request times out. |
| `brand-analysis` | On demand | Refreshes an account's brand analysis. |

### 6. Local development

Run three processes:

1. `npm run dev`: the app on `http://localhost:3000`.
2. `ngrok http --url=<your-static-domain> 3000`: a public HTTPS URL for the app. **Meta requires HTTPS redirect URLs**, so Instagram connect can't use `http://localhost`. Set `BETTER_AUTH_URL` and `NEXT_PUBLIC_APP_URL` in `.env` to the ngrok URL and register `<ngrok-url>/api/instagram/callback` in the Meta app.
3. `npx trigger.dev dev`: runs the background jobs locally with the **dev** secret key from `.env`. Scheduled posts only publish while this is running.

### 7. Post-deploy test checklist

- [ ] Sign in on the Vercel URL.
- [ ] Instagram shows as connected (karobaar.demo), or connect it.
- [ ] Open **Products** → **Create Instagram post** → the branded image and caption appear.
- [ ] Open the post in AI Studio → schedule it **2 minutes ahead**.
- [ ] The post goes live on **karobaar.demo** within about a minute of its time.
- [ ] In the Trigger.dev dashboard (Production), the `publish-due` and `product-drafts` runs succeed.

### 8. Known gaps

- **Gemini image generation** needs billing enabled in Google AI Studio (templates are used meanwhile).
- **Emails** (verification, approvals, post notices) need a real `RESEND_API_KEY`.
- **LinkedIn** is coming soon.
- **Sample products** are shown until `STORE_PRODUCTS_URL` points to the Store app's API.

### 9. Security

- Never commit `.env` (it is git-ignored, as are `.vscode/` and `.trigger/`).
- Share keys privately, never in the repo, issues or group chats.
- Rotate any key that has appeared in a screenshot or chat.


# Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploying to Vercel

AutoPost runs as two pieces: the **Next.js app on Vercel** and the **background jobs on Trigger.dev** (scheduled publishing, missed-post checks, approval timeouts, product drafts). Both need the same environment variables.

### 1. Environment variables

Set these in Vercel → Project → Settings → Environment Variables (Production, and Preview if you use it). Never commit values; `.env` is git-ignored.

| Variable | Required | What it is |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Neon Postgres connection string (pooled endpoint, `sslmode=require`). |
| `BETTER_AUTH_SECRET` | Yes | Random 32+ byte secret for sessions (`openssl rand -base64 32`). |
| `BETTER_AUTH_URL` | Yes | Public app URL, e.g. `https://your-app.vercel.app`. |
| `NEXT_PUBLIC_APP_URL` | Yes | Same public app URL. Used for OAuth redirects and email links. |
| `ENCRYPTION_KEY` | Yes | 32-byte hex key used to encrypt stored social tokens (`openssl rand -hex 32`). Keep the same value across deploys or stored tokens can't be read. |
| `AI_PROVIDER` | No | `gemini` (default) or `openai`. |
| `GEMINI_API_KEY` | Yes (Gemini) | Google AI Studio API key. |
| `GEMINI_TEXT_MODEL` / `GEMINI_IMAGE_MODEL` | No | Override the default Gemini models. |
| `OPENAI_API_KEY` | Only for `AI_PROVIDER=openai` | OpenAI API key. |
| `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` | Yes | IAM user with `s3:PutObject` and `s3:GetObject` on the bucket. |
| `AWS_REGION` | Yes | Bucket region, e.g. `ap-southeast-1`. |
| `AWS_S3_BUCKET` | Yes | Bucket name for post images, logos and feed grids. |
| `INSTAGRAM_APP_ID` / `INSTAGRAM_APP_SECRET` | Yes | Meta app ID and app secret. |
| `INSTAGRAM_LOGIN_CONFIG_ID` | Yes | Facebook Login for Business configuration ID. |
| `INSTAGRAM_WEBHOOK_VERIFY_TOKEN` | If using webhooks | Any random string; enter the same value in the Meta webhook settings. |
| `RESEND_API_KEY` | For email | Resend API key (verification, approval and post emails). |
| `TRIGGER_PROJECT_REF` | Yes | Trigger.dev project ref (`proj_...`). |
| `TRIGGER_SECRET_KEY` | Yes | Trigger.dev **prod** secret key (`tr_prod_...`) on Vercel; the dev key (`tr_dev_...`) locally. |
| `STORE_PRODUCTS_URL` | No | Store API returning a JSON array (or `{ "products": [...] }`) of products. Without it the demo catalog is used. |
| `STORE_API_KEY` | No | Sent as `Authorization: Bearer` to `STORE_PRODUCTS_URL`. |
| `STORE_WHATSAPP_NUMBER` | No | Shown on product posts under "Order on WhatsApp". |
| `LINKEDIN_SCRAPER_API_URL` / `LINKEDIN_SCRAPER_API_KEY` | Only for LinkedIn | LinkedIn analysis scraper. |

After the first deploy, run the database migrations once against production: `npx prisma migrate deploy` (with `DATABASE_URL` pointing at production).

### 2. Meta (Instagram) app settings

In the Meta developer dashboard for the app:

- **Facebook Login for Business → Settings → Valid OAuth Redirect URIs:** add `https://<your-domain>/api/instagram/callback` (keep any dev/ngrok URL you still use).
- **App settings → Basic → App domains:** add `<your-domain>`.
- **Webhooks (optional):** callback URL `https://<your-domain>/api/instagram/webhook`, verify token = `INSTAGRAM_WEBHOOK_VERIFY_TOKEN`.
- The redirect URI must match `NEXT_PUBLIC_APP_URL` exactly (same scheme and host, no trailing slash).

### 3. S3 bucket

- **Public read** for objects: Instagram downloads post images from their public S3 URL when publishing. In the app itself images are loaded through `/api/media`, so they still show on networks that block S3.
- **CORS** (Permissions → CORS): the browser uploads logos and post images straight to S3 with pre-signed URLs, so allow your app origins:

```json
[
  {
    "AllowedOrigins": ["https://<your-domain>", "http://localhost:3000"],
    "AllowedMethods": ["GET", "PUT"],
    "AllowedHeaders": ["*"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3000
  }
]
```

### 4. Trigger.dev

The tasks live in `./trigger` and are configured in `trigger.config.ts`:

| Task | When | What |
| --- | --- | --- |
| `publish-due` | Every minute | Publishes APPROVED posts whose scheduled time has arrived. |
| `daily-check` | Hourly | Missed-post detection, generation and routing per account. |
| `product-drafts` | Every 10 minutes | Creates a draft post for each new store product. |
| `approval-timer` | Delayed (per post) | Auto-posts when an approval request times out. |
| `brand-analysis` | On demand | Refreshes an account's brand analysis. |

Steps:

1. Log in once: `npx trigger.dev@latest login`.
2. In the Trigger.dev dashboard → Production → Environment Variables, add every variable from step 1 that the jobs use (`DATABASE_URL`, `ENCRYPTION_KEY`, `NEXT_PUBLIC_APP_URL`, the AI, AWS, Instagram, Resend and `STORE_*` variables). Tasks run on Trigger.dev's servers, not Vercel, so they don't see Vercel's variables. (Alternatively, add the `syncVercelEnvVars` build extension.)
3. Deploy the tasks: `npx trigger.dev@latest deploy` (uses `TRIGGER_PROJECT_REF`). Re-run it whenever files in `./trigger` or the code they import change.
4. On Vercel, set `TRIGGER_SECRET_KEY` to the **prod** key so the app triggers production runs.
5. Check the dashboard: the three scheduled tasks should appear under Schedules.

Local development: run `npx trigger.dev@latest dev` next to `npm run dev`. It uses the dev key from `.env`.
