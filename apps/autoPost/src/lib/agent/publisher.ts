import type { Platform } from "@prisma/client";
import { prisma } from "@crackastore/db";
import { db } from "@/lib/db";
import { decrypt } from "@/lib/encryption";
import { GRAPH_BASE } from "@/lib/instagram/graph";
import { formatPlatformName } from "@/lib/ai/platform-constraints";
import { sendReauthRequiredEmail } from "@/lib/email";

/**
 * Publisher (Task 4).
 *
 * A platform-agnostic `PublisherAdapter` seam plus an Instagram adapter that
 * turns a generated post into a live post (create media container -> publish).
 *
 * Design rules:
 *  - The adapter NEVER throws. It always resolves to a `PublishResult` so
 *    background jobs (Trigger.dev) can branch on the outcome instead of
 *    wrapping every call in try/catch.
 *  - Tokens are Page access tokens from Facebook Login for Business and do
 *    not expire on a schedule; a stored expiry in the past (or a revoked
 *    token) short-circuits to a reauth flow.
 *  - 401/403 (or IG error code 190) => `TOKEN_EXPIRED`: the account is marked
 *    `TOKEN_EXPIRED` and a reauth email is sent. Not retryable.
 *  - 429 => `RATE_LIMITED`: retryable (let the job retry later).
 *  - 5xx => `SERVER_ERROR`: retryable with backoff.
 *  - 4xx media problems => `INVALID_MEDIA`: not retryable.
 */


/** Container readiness polling (image containers are usually instant). */
const CONTAINER_POLL_ATTEMPTS = 6;
const CONTAINER_POLL_DELAY_MS = 2000;

/** Why a publish attempt failed, used by callers to decide whether to retry. */
export type PublishErrorKind =
  | "TOKEN_EXPIRED"
  | "RATE_LIMITED"
  | "SERVER_ERROR"
  | "INVALID_MEDIA"
  | "MISCONFIGURED"
  | "UNKNOWN";

/** The minimal account shape an adapter needs to publish. */
export interface PublishAccount {
  id: string;
  userId: string;
  platform: Platform;
  platformUserId: string | null;
  /** Encrypted (AES-256-GCM) access token as stored on `ConnectedAccount`. */
  accessToken: string | null;
  tokenExpiresAt: Date | null;
}

export interface PublishContext {
  account: PublishAccount;
  /** A publicly reachable image URL (e.g. a public S3 object). */
  imageUrl: string;
  /** The final, composed caption (caption + hashtags + CTA). */
  caption: string;
  /** Recipient for reauth notifications; falls back to the user's email. */
  notificationEmail?: string | null;
}

export type PublishResult =
  | { ok: true; platformPostId: string }
  | {
      ok: false;
      kind: PublishErrorKind;
      /** True when a later retry could plausibly succeed. */
      retryable: boolean;
      error: string;
    };

export interface PublisherAdapter {
  readonly platform: Platform;
  publish(ctx: PublishContext): Promise<PublishResult>;
}

/** Shape of a Meta/Instagram Graph API error body. */
interface GraphErrorBody {
  error?: {
    message?: string;
    type?: string;
    code?: number;
    error_subcode?: number;
    fbtrace_id?: string;
  };
}

function log(...args: unknown[]): void {
  console.log("[publisher]", ...args);
}

function err(kind: PublishErrorKind, retryable: boolean, message: string): PublishResult {
  return { ok: false, kind, retryable, error: message };
}

/**
 * Build a single caption string for platforms that publish caption + hashtags
 * together (e.g. Instagram). Hashtags are appended on their own line.
 */
export function composeCaption(
  caption: string | null | undefined,
  hashtags?: string[] | null,
  cta?: string | null
): string {
  const parts: string[] = [];
  const body = (caption ?? "").trim();
  if (body) parts.push(body);

  const ctaText = (cta ?? "").trim();
  if (ctaText && !body.includes(ctaText)) parts.push(ctaText);

  const tags = (hashtags ?? [])
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t) => (t.startsWith("#") ? t : `#${t}`));
  if (tags.length > 0) parts.push(tags.join(" "));

  return parts.join("\n\n");
}

/**
 * Classify a non-OK Graph API HTTP response into a `PublishErrorKind`.
 */
function classifyGraphError(
  status: number,
  body: GraphErrorBody
): { kind: PublishErrorKind; retryable: boolean } {
  const code = body.error?.code;

  // Invalid/expired OAuth token.
  if (status === 401 || status === 403 || code === 190 || code === 102) {
    return { kind: "TOKEN_EXPIRED", retryable: false };
  }

  // Rate limiting (HTTP 429 or IG application/user rate-limit codes).
  if (status === 429 || code === 4 || code === 17 || code === 32 || code === 613) {
    return { kind: "RATE_LIMITED", retryable: true };
  }

  // Transient server-side errors.
  if (status >= 500 || code === 1 || code === 2) {
    return { kind: "SERVER_ERROR", retryable: true };
  }

  // Bad request that is almost always the media itself (unreachable URL,
  // unsupported aspect ratio, etc.) — retrying with the same input won't help.
  if (status === 400) {
    return { kind: "INVALID_MEDIA", retryable: false };
  }

  return { kind: "UNKNOWN", retryable: false };
}

async function parseErrorBody(res: Response): Promise<GraphErrorBody> {
  try {
    return (await res.json()) as GraphErrorBody;
  } catch {
    return {};
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Mark the account as needing reauth and email the user a reconnect link.
 * Best-effort: failures here never change the publish outcome.
 */
async function handleTokenExpired(
  account: PublishAccount,
  notificationEmail?: string | null
): Promise<void> {
  try {
    await db.connectedAccount.update({
      where: { id: account.id },
      data: { accountState: "TOKEN_EXPIRED" },
    });
  } catch (e) {
    log("failed to set accountState=TOKEN_EXPIRED:", (e as Error).message);
  }

  try {
    let to = notificationEmail ?? null;
    if (!to) {
      const user = await prisma().user.findUnique({
        where: { id: account.userId },
        select: { email: true },
      });
      to = user?.email ?? null;
    }
    if (!to) {
      log("no recipient email for reauth notification; skipping email.");
      return;
    }

    const appUrl = process.env.SOCIAL_APP_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3003";
    await sendReauthRequiredEmail({
      userId: account.userId,
      to,
      platform: formatPlatformName(account.platform),
      reconnectUrl: `${appUrl}/api/instagram/connect`,
    });
  } catch (e) {
    log("failed to send reauth email:", (e as Error).message);
  }
}

/**
 * Ensure we have a usable, decrypted Instagram access token.
 *
 * Returns the token to use, or a `PublishResult` failure when the token is
 * missing/expired and cannot be refreshed.
 */
async function ensureInstagramToken(
  account: PublishAccount,
  notificationEmail?: string | null
): Promise<{ token: string } | { failure: PublishResult }> {
  if (!account.accessToken) {
    await handleTokenExpired(account, notificationEmail);
    return {
      failure: err("TOKEN_EXPIRED", false, "Account has no stored access token."),
    };
  }

  const token = decrypt(account.accessToken);
  const expiresAt = account.tokenExpiresAt?.getTime() ?? null;
  const now = Date.now();

  // Already expired — IG cannot refresh an expired token, so require reauth.
  if (expiresAt !== null && expiresAt <= now) {
    await handleTokenExpired(account, notificationEmail);
    return {
      failure: err("TOKEN_EXPIRED", false, "Access token has expired; reauth required."),
    };
  }

  // Page tokens (Facebook Login for Business) have no expiry date, so there is
  // nothing to refresh. If Meta revokes one (password change, removed app),
  // the Graph call fails with code 190 and the reauth flow below takes over.
  return { token };
}

/**
 * Poll a media container until it reports FINISHED (ready to publish).
 * Returns a failure result if it errors out or never becomes ready.
 */
async function waitForContainerReady(
  containerId: string,
  token: string
): Promise<PublishResult | null> {
  for (let attempt = 0; attempt < CONTAINER_POLL_ATTEMPTS; attempt++) {
    const url =
      `${GRAPH_BASE}/${containerId}` +
      `?fields=status_code,status` +
      `&access_token=${encodeURIComponent(token)}`;

    let res: Response;
    try {
      res = await fetch(url, { method: "GET" });
    } catch (e) {
      // Network blip — treat as transient and let the job retry.
      return err("SERVER_ERROR", true, `Container status fetch failed: ${(e as Error).message}`);
    }

    if (!res.ok) {
      const body = await parseErrorBody(res);
      const { kind, retryable } = classifyGraphError(res.status, body);
      return err(kind, retryable, body.error?.message ?? `Container status error ${res.status}`);
    }

    const data = (await res.json()) as { status_code?: string; status?: string };
    const statusCode = data.status_code;

    if (statusCode === "FINISHED") return null;
    if (statusCode === "ERROR" || statusCode === "EXPIRED") {
      return err("INVALID_MEDIA", false, `Container ${statusCode}: ${data.status ?? ""}`.trim());
    }

    // IN_PROGRESS / PUBLISHED-not-yet — wait and re-check.
    await sleep(CONTAINER_POLL_DELAY_MS);
  }

  // Never became ready within the budget — let the job retry.
  return err("SERVER_ERROR", true, "Media container did not become ready in time.");
}

/**
 * Instagram publisher: create an image media container, wait for it to be
 * ready, then publish it. Uses the Graph API (graph.facebook.com) with the
 * Page access token stored by the Facebook Login for Business connect flow.
 */
export const instagramPublisher: PublisherAdapter = {
  platform: "INSTAGRAM",

  async publish(ctx: PublishContext): Promise<PublishResult> {
    const { account, imageUrl, caption, notificationEmail } = ctx;

    if (!account.platformUserId) {
      return err("MISCONFIGURED", false, "Account is missing its Instagram user id.");
    }
    if (!imageUrl) {
      return err("INVALID_MEDIA", false, "A public image URL is required to publish.");
    }

    // 1. Ensure a usable token (refresh-if-needed / reauth-if-expired).
    const tokenResult = await ensureInstagramToken(account, notificationEmail);
    if ("failure" in tokenResult) return tokenResult.failure;
    const token = tokenResult.token;

    const igUserId = account.platformUserId;

    // 2. Create the media container.
    let creationId: string;
    try {
      const createBody = new URLSearchParams({
        image_url: imageUrl,
        caption: caption ?? "",
        access_token: token,
      });
      const createRes = await fetch(
        `${GRAPH_BASE}/${igUserId}/media`,
        {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: createBody.toString(),
        }
      );

      if (!createRes.ok) {
        const body = await parseErrorBody(createRes);
        const { kind, retryable } = classifyGraphError(createRes.status, body);
        if (kind === "TOKEN_EXPIRED") {
          await handleTokenExpired(account, notificationEmail);
        }
        return err(kind, retryable, body.error?.message ?? `Container create failed (${createRes.status}).`);
      }

      const data = (await createRes.json()) as { id?: string };
      if (!data.id) {
        return err("UNKNOWN", false, "Container create returned no id.");
      }
      creationId = data.id;
    } catch (e) {
      return err("SERVER_ERROR", true, `Container create threw: ${(e as Error).message}`);
    }

    // 3. Wait for the container to be ready (images are usually instant).
    const notReady = await waitForContainerReady(creationId, token);
    if (notReady) {
      if (notReady.ok === false && notReady.kind === "TOKEN_EXPIRED") {
        await handleTokenExpired(account, notificationEmail);
      }
      return notReady;
    }

    // 4. Publish the container.
    try {
      const publishBody = new URLSearchParams({
        creation_id: creationId,
        access_token: token,
      });
      const publishRes = await fetch(
        `${GRAPH_BASE}/${igUserId}/media_publish`,
        {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: publishBody.toString(),
        }
      );

      if (!publishRes.ok) {
        const body = await parseErrorBody(publishRes);
        const { kind, retryable } = classifyGraphError(publishRes.status, body);
        if (kind === "TOKEN_EXPIRED") {
          await handleTokenExpired(account, notificationEmail);
        }
        return err(kind, retryable, body.error?.message ?? `Publish failed (${publishRes.status}).`);
      }

      const data = (await publishRes.json()) as { id?: string };
      if (!data.id) {
        return err("UNKNOWN", false, "Publish returned no media id.");
      }

      log(`published IG media ${data.id} for account ${account.id}`);
      return { ok: true, platformPostId: data.id };
    } catch (e) {
      return err("SERVER_ERROR", true, `Publish threw: ${(e as Error).message}`);
    }
  },
};

const ADAPTERS: Partial<Record<Platform, PublisherAdapter>> = {
  INSTAGRAM: instagramPublisher,
};

/**
 * Resolve the publisher adapter for a platform.
 * Returns null for platforms without an adapter yet (e.g. LinkedIn).
 */
export function getPublisher(platform: Platform): PublisherAdapter | null {
  return ADAPTERS[platform] ?? null;
}

/**
 * Convenience entry point used by the agent / studio: select the adapter for
 * the account's platform and publish. Never throws.
 */
export async function publish(ctx: PublishContext): Promise<PublishResult> {
  const adapter = getPublisher(ctx.account.platform);
  if (!adapter) {
    return err(
      "MISCONFIGURED",
      false,
      `No publisher adapter for platform ${ctx.account.platform}.`
    );
  }
  return adapter.publish(ctx);
}
