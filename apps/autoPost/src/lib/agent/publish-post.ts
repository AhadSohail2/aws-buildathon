import { db } from "@/lib/db";
import type { GeneratedPost } from "@prisma/client";
import { formatPlatformName } from "@/lib/ai/platform-constraints";
import {
  composeCaption,
  publish,
  type PublishErrorKind,
} from "./publisher";
import { recordPostForStreak } from "./streak";

/**
 * Shared "publish a generated post" routine used by every publish path:
 * AUTO_UPLOAD routing, the email approve link, and the approval-timer timeout.
 *
 * Responsibilities (the publisher itself only talks to the platform API):
 *  - Compose the final caption (caption + CTA + hashtags).
 *  - Call the platform publisher.
 *  - On success: mark the post UPLOADED, record a TrackedPost, advance streak.
 *  - On failure: mark the post FAILED with the error.
 *
 * It NEVER throws and NEVER sends emails — callers decide which notification to
 * send based on the returned outcome (auto-posted vs approved vs timeout vs
 * failed). The publisher already handles reauth emails on token expiry.
 */

/** Hashtags are stored as JSON; coerce to a string[] for composition. */
function readHashtags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((t): t is string => typeof t === "string");
}

export interface PublishPostContext {
  /** Resolved recipient for any notification email the caller sends. */
  recipientEmail: string | null;
  /** "Instagram", "LinkedIn", … for email copy. */
  platformName: string;
  userId: string;
}

export type PublishPostOutcome =
  | {
      ok: true;
      platformPostId: string;
      post: GeneratedPost;
      context: PublishPostContext;
    }
  | {
      ok: false;
      kind: PublishErrorKind | "NOT_PUBLISHABLE";
      retryable: boolean;
      error: string;
      /** Null only when the post could not be loaded at all. */
      post: GeneratedPost | null;
      context: PublishPostContext | null;
    };

/** Post statuses from which publishing is allowed. */
const PUBLISHABLE_STATUSES = new Set([
  "DRAFT",
  "GENERATED",
  "PENDING_APPROVAL",
  "APPROVED",
  "FAILED",
]);

/**
 * Publish a `GeneratedPost` by id. Pass `timezone` so the streak buckets the
 * post into the correct calendar day (defaults to the schedule/UTC).
 */
export async function publishGeneratedPost(
  postId: string,
  options: { timezone?: string } = {}
): Promise<PublishPostOutcome> {
  const post = await db.generatedPost.findUnique({
    where: { id: postId },
    include: {
      account: { include: { settings: true } },
      user: { select: { email: true } },
    },
  });

  if (!post) {
    return {
      ok: false,
      kind: "NOT_PUBLISHABLE",
      retryable: false,
      error: `Generated post ${postId} not found.`,
      post: null,
      context: null,
    };
  }

  const platformName = formatPlatformName(post.account.platform);
  const recipientEmail =
    post.account.settings?.notificationEmail ?? post.user.email ?? null;
  const context: PublishPostContext = {
    recipientEmail,
    platformName,
    userId: post.userId,
  };

  if (!PUBLISHABLE_STATUSES.has(post.status)) {
    return {
      ok: false,
      kind: "NOT_PUBLISHABLE",
      retryable: false,
      error: `Post ${postId} is in status ${post.status} and cannot be published.`,
      post,
      context,
    };
  }

  if (!post.imageUrl) {
    await markFailed(postId, "Post has no image to publish.");
    return {
      ok: false,
      kind: "NOT_PUBLISHABLE",
      retryable: false,
      error: "Post has no image to publish.",
      post,
      context,
    };
  }

  const caption = composeCaption(
    post.caption,
    readHashtags(post.hashtags),
    post.cta
  );

  const result = await publish({
    account: {
      id: post.account.id,
      userId: post.account.userId,
      platform: post.account.platform,
      platformUserId: post.account.platformUserId,
      accessToken: post.account.accessToken,
      tokenExpiresAt: post.account.tokenExpiresAt,
    },
    imageUrl: post.imageUrl,
    caption,
    notificationEmail: recipientEmail,
  });

  if (!result.ok) {
    await markFailed(postId, result.error);
    return {
      ok: false,
      kind: result.kind,
      retryable: result.retryable,
      error: result.error,
      post,
      context,
    };
  }

  const publishedAt = new Date();
  const updated = await db.generatedPost.update({
    where: { id: postId },
    data: {
      status: "UPLOADED",
      publishedAt,
      platformPostId: result.platformPostId,
    },
  });

  // Track the live post and advance the streak. Best-effort: a bookkeeping
  // failure must not turn a successful publish into a failure.
  try {
    await db.trackedPost.create({
      data: {
        accountId: post.accountId,
        platformPostId: result.platformPostId,
        source: "AGENT",
        postedAt: publishedAt,
        generatedPostId: postId,
      },
    });
  } catch (e) {
    console.error("[publish-post] failed to create TrackedPost:", (e as Error).message);
  }

  try {
    await recordPostForStreak(post.accountId, publishedAt, options.timezone);
  } catch (e) {
    console.error("[publish-post] failed to update streak:", (e as Error).message);
  }

  return { ok: true, platformPostId: result.platformPostId, post: updated, context };
}

async function markFailed(postId: string, reason: string): Promise<void> {
  try {
    await db.generatedPost.update({
      where: { id: postId },
      data: { status: "FAILED", description: reason },
    });
  } catch (e) {
    console.error("[publish-post] failed to mark post FAILED:", (e as Error).message);
  }
}
