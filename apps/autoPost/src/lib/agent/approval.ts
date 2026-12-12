import { randomUUID } from "crypto";
import { tasks } from "@trigger.dev/sdk";
import { db } from "@/lib/db";
import type { ApprovalAction, GeneratedPost } from "@prisma/client";
import { formatPlatformName } from "@/lib/ai/platform-constraints";
import {
  sendApprovalRequestEmail,
  sendAutoPostedEmail,
  sendDraftReadyEmail,
  sendPostFailedEmail,
} from "@/lib/email";
import { notifyAdminInstagramDraft } from "@/lib/whatsapp/notify-draft";
import { publishGeneratedPost } from "./publish-post";
// Type-only import: erased at build time, so the trigger task module is never
// bundled into Next.js. We trigger it by id via `tasks.trigger`.
import type { approvalTimerTask } from "../../../trigger/approval-timer";

/**
 * Approval system (Feature 5).
 *
 * When the store owner has WhatsApp connected with an admin phone, drafts are
 * sent there for YES approval — never AUTO_UPLOAD and never the approval-timer
 * (silence / reject does not publish).
 *
 * Otherwise routes by `ApprovalMode`: email tokens + Trigger.dev approval-timer
 * for NOTIFY_AND_WAIT, immediate publish for AUTO_UPLOAD, or draft-only email.
 */

/** Default wait window when an account has no explicit `waitDurationMinutes`. */
export const DEFAULT_WAIT_MINUTES = 120;

export type RouteAction = "AUTO_POSTED" | "NOTIFY_SENT" | "DRAFT_SENT" | "FAILED";

export interface RouteResult {
  action: RouteAction;
  postId: string;
  /** Set for NOTIFY_AND_WAIT. */
  approvalTokenId?: string;
  /** Set when publishing/notification failed. */
  error?: string;
}

function appUrl(): string {
  return process.env.SOCIAL_APP_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3003";
}

/** Human-readable wait window, e.g. 120 -> "2 hours", 90 -> "1 hour 30 minutes". */
export function formatWaitWindow(minutes: number): string {
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"}`;
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  const hourPart = `${hours} hour${hours === 1 ? "" : "s"}`;
  if (rem === 0) return hourPart;
  return `${hourPart} ${rem} minute${rem === 1 ? "" : "s"}`;
}

function readHashtags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((t): t is string => typeof t === "string");
}

/**
 * Create a one-time approval token for a post and persist the approval window
 * on the post (`approvalSentAt` / `approvalExpiresAt`). Returns the raw token
 * string and its expiry.
 */
export async function createApprovalToken(
  postId: string,
  waitMinutes: number
): Promise<{ token: string; expiresAt: Date; id: string }> {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + waitMinutes * 60_000);
  const token = randomUUID();

  const created = await db.approvalToken.create({
    data: { token, postId, expiresAt },
  });

  await db.generatedPost.update({
    where: { id: postId },
    data: { approvalSentAt: now, approvalExpiresAt: expiresAt },
  });

  return { token, expiresAt, id: created.id };
}

/**
 * Route a generated post into its approval flow (Feature 5.1–5.3).
 *
 * The post must already exist with its content (caption/image) populated.
 * `timezone` is forwarded to the streak update when publishing immediately.
 */
export async function routeGeneratedPost(
  postId: string,
  options: { timezone?: string } = {}
): Promise<RouteResult> {
  const post = await db.generatedPost.findUnique({
    where: { id: postId },
    include: {
      account: { include: { settings: true } },
      user: { select: { email: true } },
    },
  });

  if (!post) {
    return { action: "FAILED", postId, error: "Post not found." };
  }

  const platform = formatPlatformName(post.account.platform);
  const recipient =
    post.account.settings?.notificationEmail ?? post.user.email ?? null;
  const hashtags = readHashtags(post.hashtags);
  const mode = post.account.settings?.approvalMode ?? "NOTIFY_AND_WAIT";

  // WhatsApp YES approval wins over AUTO_UPLOAD / email timer / draft-only.
  if (post.imageUrl) {
    const viaWhatsApp = await routeViaWhatsAppApproval({
      userId: post.userId,
      postId: post.id,
      imageUrl: post.imageUrl,
      caption: post.caption,
      hashtags: post.hashtags,
      title: post.title,
    });
    if (viaWhatsApp) return viaWhatsApp;
  }

  if (mode === "AUTO_UPLOAD") {
    return routeAutoUpload(postId, options.timezone);
  }

  if (mode === "DRAFT_ONLY") {
    if (recipient) {
      await sendDraftReadyEmail({
        userId: post.userId,
        to: recipient,
        platform,
        imageUrl: post.imageUrl,
        caption: post.caption,
        hashtags,
        reviewUrl: `${appUrl()}/posts?highlight=${postId}`,
      });
    }
    return { action: "DRAFT_SENT", postId };
  }

  // NOTIFY_AND_WAIT (default) — email + optional timeout auto-post.
  const waitMinutes =
    post.account.settings?.waitDurationMinutes ?? DEFAULT_WAIT_MINUTES;

  await db.generatedPost.update({
    where: { id: postId },
    data: { status: "PENDING_APPROVAL" },
  });

  const { token, expiresAt, id } = await createApprovalToken(postId, waitMinutes);

  if (recipient) {
    await sendApprovalRequestEmail({
      userId: post.userId,
      to: recipient,
      platform,
      imageUrl: post.imageUrl,
      caption: post.caption,
      hashtags,
      approveUrl: `${appUrl()}/api/agent/approve/${token}`,
      rejectUrl: `${appUrl()}/api/agent/reject/${token}`,
      editUrl: `${appUrl()}/studio?post=${postId}`,
      waitWindow: formatWaitWindow(waitMinutes),
    });
  }

  // Schedule the timeout auto-post. Best-effort: if Trigger.dev is not
  // configured the approval email still works; we just won't auto-post on
  // timeout (the post stays PENDING_APPROVAL until the user acts).
  try {
    await tasks.trigger<typeof approvalTimerTask>(
      "approval-timer",
      { token, postId },
      { delay: expiresAt }
    );
  } catch (e) {
    console.error(
      "[approval] failed to schedule approval-timer:",
      (e as Error).message
    );
  }

  return { action: "NOTIFY_SENT", postId, approvalTokenId: id };
}

/**
 * Prefer WhatsApp admin YES when available. Returns null so callers fall back
 * to email / AUTO_UPLOAD when the store has no WhatsApp admin.
 */
async function routeViaWhatsAppApproval(input: {
  userId: string;
  postId: string;
  imageUrl: string;
  caption: string | null;
  hashtags: unknown;
  title: string | null;
}): Promise<RouteResult | null> {
  const result = await notifyAdminInstagramDraft(input);

  if (result.reason === "no_store" || result.reason === "no_whatsapp") {
    return null;
  }

  // Do not create an approval token or schedule approval-timer. Reject / ignore
  // must leave the draft unpublished until an explicit YES.
  return {
    action: "NOTIFY_SENT",
    postId: input.postId,
    ...(result.reason === "send_failed"
      ? { error: "WhatsApp approval notify failed." }
      : {}),
  };
}

async function routeAutoUpload(
  postId: string,
  timezone?: string
): Promise<RouteResult> {
  const outcome = await publishGeneratedPost(postId, { timezone });

  if (outcome.ok) {
    const { context } = outcome;
    if (context.recipientEmail) {
      await sendAutoPostedEmail({
        userId: context.userId,
        to: context.recipientEmail,
        platform: context.platformName,
        imageUrl: outcome.post.imageUrl,
        caption: outcome.post.caption,
        hashtags: readHashtags(outcome.post.hashtags),
        viewPostUrl: `${appUrl()}/posts?highlight=${postId}`,
      });
    }
    return { action: "AUTO_POSTED", postId };
  }

  if (outcome.context?.recipientEmail) {
    await sendPostFailedEmail({
      userId: outcome.context.userId,
      to: outcome.context.recipientEmail,
      platform: outcome.context.platformName,
      reason: outcome.error,
      retryUrl: `${appUrl()}/studio?post=${postId}`,
    });
  }
  return { action: "FAILED", postId, error: outcome.error };
}

// ── Token claim primitives (used by approve/reject routes + the timer) ───────

export type ClaimReason = "not_found" | "expired" | "already_used";

export type ClaimResult =
  | { ok: true; post: GeneratedPost }
  | { ok: false; reason: ClaimReason };

/**
 * Atomically claim an approval token for an explicit user action (approve or
 * reject). Validates existence, prior use, and expiry, then marks the token
 * used with the chosen action in a single conditional update so concurrent
 * clicks / the timer cannot double-act.
 */
export async function claimApprovalToken(
  token: string,
  action: ApprovalAction
): Promise<ClaimResult> {
  const record = await db.approvalToken.findUnique({
    where: { token },
    include: { post: true },
  });

  if (!record) return { ok: false, reason: "not_found" };
  if (record.usedAt) return { ok: false, reason: "already_used" };
  if (record.expiresAt.getTime() <= Date.now()) {
    return { ok: false, reason: "expired" };
  }

  const claimed = await db.approvalToken.updateMany({
    where: { token, usedAt: null },
    data: { usedAt: new Date(), actionTaken: action },
  });
  if (claimed.count === 0) return { ok: false, reason: "already_used" };

  return { ok: true, post: record.post };
}

/**
 * Claim a token for the timeout auto-post. Unlike {@link claimApprovalToken}
 * this leaves `actionTaken` null (meaning "auto-posted, no user action") and
 * only succeeds when the user never responded. Returns the post to publish, or
 * null when the token is missing/already actioned.
 */
export async function claimApprovalTokenForTimeout(
  token: string
): Promise<GeneratedPost | null> {
  const record = await db.approvalToken.findUnique({
    where: { token },
    include: { post: true },
  });
  if (!record || record.usedAt) return null;

  const claimed = await db.approvalToken.updateMany({
    where: { token, usedAt: null },
    data: { usedAt: new Date() },
  });
  if (claimed.count === 0) return null;

  return record.post;
}
