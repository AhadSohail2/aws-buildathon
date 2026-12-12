import * as React from "react";
import { sendEmail, type SendEmailResult } from "./send";
import { VerificationEmail } from "@/emails/templates/verification";
import { PasswordResetEmail } from "@/emails/templates/password-reset";
import { ApprovalRequestEmail } from "@/emails/templates/approval-request";
import { AutoPostedEmail } from "@/emails/templates/auto-posted";
import { AutoPostedAfterTimeoutEmail } from "@/emails/templates/auto-posted-after-timeout";
import { PostApprovedEmail } from "@/emails/templates/post-approved";
import { PostRejectedEmail } from "@/emails/templates/post-rejected";
import { DraftReadyEmail } from "@/emails/templates/draft-ready";
import { PostFailedEmail } from "@/emails/templates/post-failed";
import { ReauthRequiredEmail } from "@/emails/templates/reauth-required";

/** Shared payload describing a generated post for preview emails. */
export interface PostEmailPayload {
  userId: string;
  to: string;
  platform: string;
  imageUrl?: string | null;
  caption?: string | null;
  hashtags?: string[];
}

// ── Auth emails ────────────────────────────────────────────────────────────
// Backward-compatible signatures used by Better Auth callbacks. userId is
// optional so the existing call sites keep working; pass it to enable logging.

export const sendVerificationEmail = async (
  email: string,
  url: string,
  userId?: string
): Promise<SendEmailResult> =>
  sendEmail({
    to: email,
    subject: "Verify your email address",
    react: <VerificationEmail url={url} />,
    type: "EMAIL_VERIFICATION",
    userId,
  });

export const sendPasswordResetEmail = async (
  email: string,
  url: string,
  userId?: string
): Promise<SendEmailResult> =>
  sendEmail({
    to: email,
    subject: "Reset your password",
    react: <PasswordResetEmail url={url} />,
    type: "PASSWORD_RESET",
    userId,
  });

export const sendChangeEmailConfirmationEmail = async (
  email: string,
  url: string,
  userId?: string
): Promise<SendEmailResult> =>
  sendEmail({
    to: email,
    subject: "Confirm your new email address",
    react: <VerificationEmail url={url} />,
    type: "EMAIL_VERIFICATION",
    userId,
  });

// ── Agent / approval emails ──────────────────────────────────────────────────

export const sendApprovalRequestEmail = async (args: {
  userId: string;
  to: string;
  platform: string;
  imageUrl?: string | null;
  caption?: string | null;
  hashtags?: string[];
  approveUrl: string;
  rejectUrl: string;
  editUrl: string;
  waitWindow: string;
}): Promise<SendEmailResult> =>
  sendEmail({
    to: args.to,
    subject: `Approve your ${args.platform} post`,
    react: (
      <ApprovalRequestEmail
        platform={args.platform}
        imageUrl={args.imageUrl}
        caption={args.caption}
        hashtags={args.hashtags}
        approveUrl={args.approveUrl}
        rejectUrl={args.rejectUrl}
        editUrl={args.editUrl}
        waitWindow={args.waitWindow}
      />
    ),
    type: "APPROVAL_REQUIRED",
    userId: args.userId,
  });

export const sendAutoPostedEmail = async (
  args: PostEmailPayload & { viewPostUrl: string }
): Promise<SendEmailResult> =>
  sendEmail({
    to: args.to,
    subject: `Your ${args.platform} post is live`,
    react: (
      <AutoPostedEmail
        platform={args.platform}
        imageUrl={args.imageUrl}
        caption={args.caption}
        hashtags={args.hashtags}
        viewPostUrl={args.viewPostUrl}
      />
    ),
    type: "POST_UPLOADED",
    userId: args.userId,
  });

export const sendAutoPostedAfterTimeoutEmail = async (
  args: PostEmailPayload & { viewPostUrl: string; waitWindow: string }
): Promise<SendEmailResult> =>
  sendEmail({
    to: args.to,
    subject: `We published your ${args.platform} post`,
    react: (
      <AutoPostedAfterTimeoutEmail
        platform={args.platform}
        imageUrl={args.imageUrl}
        caption={args.caption}
        hashtags={args.hashtags}
        viewPostUrl={args.viewPostUrl}
        waitWindow={args.waitWindow}
      />
    ),
    type: "POST_UPLOADED",
    userId: args.userId,
  });

export const sendPostApprovedEmail = async (
  args: PostEmailPayload & { viewPostUrl: string }
): Promise<SendEmailResult> =>
  sendEmail({
    to: args.to,
    subject: `Your ${args.platform} post is published`,
    react: (
      <PostApprovedEmail
        platform={args.platform}
        imageUrl={args.imageUrl}
        caption={args.caption}
        hashtags={args.hashtags}
        viewPostUrl={args.viewPostUrl}
      />
    ),
    type: "POST_UPLOADED",
    userId: args.userId,
  });

export const sendPostRejectedEmail = async (args: {
  userId: string;
  to: string;
  platform: string;
  studioUrl: string;
}): Promise<SendEmailResult> =>
  sendEmail({
    to: args.to,
    subject: `Your ${args.platform} post was rejected`,
    react: <PostRejectedEmail platform={args.platform} studioUrl={args.studioUrl} />,
    type: "APPROVAL_REQUIRED",
    userId: args.userId,
  });

export const sendDraftReadyEmail = async (
  args: PostEmailPayload & { reviewUrl: string }
): Promise<SendEmailResult> =>
  sendEmail({
    to: args.to,
    subject: `Your ${args.platform} draft is ready`,
    react: (
      <DraftReadyEmail
        platform={args.platform}
        imageUrl={args.imageUrl}
        caption={args.caption}
        hashtags={args.hashtags}
        reviewUrl={args.reviewUrl}
      />
    ),
    type: "DRAFT_CREATED",
    userId: args.userId,
  });

export const sendPostFailedEmail = async (args: {
  userId: string;
  to: string;
  platform: string;
  reason?: string | null;
  retryUrl: string;
}): Promise<SendEmailResult> =>
  sendEmail({
    to: args.to,
    subject: `We couldn't publish your ${args.platform} post`,
    react: (
      <PostFailedEmail
        platform={args.platform}
        reason={args.reason}
        retryUrl={args.retryUrl}
      />
    ),
    type: "UPLOAD_FAILED",
    userId: args.userId,
  });

export const sendReauthRequiredEmail = async (args: {
  userId: string;
  to: string;
  platform: string;
  reconnectUrl: string;
}): Promise<SendEmailResult> =>
  sendEmail({
    to: args.to,
    subject: `Reconnect your ${args.platform} account`,
    react: (
      <ReauthRequiredEmail
        platform={args.platform}
        reconnectUrl={args.reconnectUrl}
      />
    ),
    type: "ACCOUNT_RECONNECT",
    userId: args.userId,
  });
