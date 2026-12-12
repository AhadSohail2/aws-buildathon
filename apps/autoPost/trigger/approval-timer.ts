import { logger, task } from "@trigger.dev/sdk";
import {
  sendAutoPostedAfterTimeoutEmail,
  sendPostFailedEmail,
} from "@/lib/email";
import {
  claimApprovalTokenForTimeout,
  formatWaitWindow,
} from "@/lib/agent/approval";
import { publishGeneratedPost } from "@/lib/agent/publish-post";

/**
 * Approval timer (Feature 5.2).
 *
 * Triggered with `{ delay: approvalExpiresAt }` only for the email
 * NOTIFY_AND_WAIT path. WhatsApp YES approval never schedules this task, so
 * silence there never publishes.
 *
 * When it fires:
 *  - If the user already approved/rejected (token used) → do nothing.
 *  - Otherwise auto-post and email an "auto-posted after timeout" notice.
 *
 * The token claim is atomic, so a click landing at the same instant as the
 * timer can never produce a double-post.
 */

interface ApprovalTimerPayload {
  token: string;
  postId: string;
}

function appUrl(): string {
  return process.env.SOCIAL_APP_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3003";
}

function readHashtags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((t): t is string => typeof t === "string");
}

export const approvalTimerTask = task({
  id: "approval-timer",
  run: async (payload: ApprovalTimerPayload) => {
    const { token, postId } = payload;

    const post = await claimApprovalTokenForTimeout(token);
    if (!post) {
      logger.info("approval-timer: token already actioned or missing; skipping", {
        token,
        postId,
      });
      return { status: "skipped" as const, reason: "already_actioned" };
    }

    const outcome = await publishGeneratedPost(post.id);

    if (!outcome.ok) {
      logger.error("approval-timer: auto-post failed", {
        postId: post.id,
        error: outcome.error,
      });
      if (outcome.context?.recipientEmail) {
        await sendPostFailedEmail({
          userId: outcome.context.userId,
          to: outcome.context.recipientEmail,
          platform: outcome.context.platformName,
          reason: outcome.error,
          retryUrl: `${appUrl()}/studio?post=${post.id}`,
        });
      }
      return { status: "failed" as const, error: outcome.error };
    }

    const { context } = outcome;
    if (context.recipientEmail) {
      const sentAt = post.approvalSentAt?.getTime();
      const expiresAt = post.approvalExpiresAt?.getTime();
      const waitMinutes =
        sentAt && expiresAt
          ? Math.max(1, Math.round((expiresAt - sentAt) / 60_000))
          : 120;

      await sendAutoPostedAfterTimeoutEmail({
        userId: context.userId,
        to: context.recipientEmail,
        platform: context.platformName,
        imageUrl: outcome.post.imageUrl,
        caption: outcome.post.caption,
        hashtags: readHashtags(outcome.post.hashtags),
        viewPostUrl: `${appUrl()}/posts?highlight=${post.id}`,
        waitWindow: formatWaitWindow(waitMinutes),
      });
    }

    logger.info("approval-timer: auto-posted after timeout", {
      postId: post.id,
      platformPostId: outcome.platformPostId,
    });
    return { status: "posted" as const, platformPostId: outcome.platformPostId };
  },
});
