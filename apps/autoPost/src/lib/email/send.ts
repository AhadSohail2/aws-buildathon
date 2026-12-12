import type { ReactElement } from "react";
import { render } from "@react-email/components";
import { Resend } from "resend";
import type { NotificationType } from "@prisma/client";
import { db } from "@/lib/db";

const resendApiKey = process.env.RESEND_API_KEY || "re_dummy";
export const resend = new Resend(resendApiKey);

/** Sender identity. Replace with a verified domain sender in production. */
export const EMAIL_FROM = process.env.EMAIL_FROM || "Karobar <onboarding@resend.dev>";

export interface SendEmailArgs {
  to: string;
  subject: string;
  react: ReactElement;
  /** Used for EmailLog categorization. */
  type: NotificationType;
  /** When provided, the send is recorded in `email_logs`. */
  userId?: string;
}

export interface SendEmailResult {
  ok: boolean;
  error?: string;
  skipped?: boolean;
}

type GatedPreferenceKey =
  | "approvalRequests"
  | "uploadSuccesses"
  | "uploadFailures"
  | "accountIssues";

/** Notification types that respect user email toggles in Settings. */
const GATED_TYPES: Partial<Record<NotificationType, GatedPreferenceKey>> = {
  APPROVAL_REQUIRED: "approvalRequests",
  POST_UPLOADED: "uploadSuccesses",
  UPLOAD_FAILED: "uploadFailures",
  ACCOUNT_RECONNECT: "accountIssues",
};

/**
 * Returns false when the user has disabled this notification category.
 * Missing preference rows default to enabled (matches schema defaults).
 */
async function isNotificationEnabled(
  userId: string,
  type: NotificationType
): Promise<boolean> {
  const prefKey = GATED_TYPES[type];
  if (!prefKey) return true;

  const prefs = await db.notificationPreference.findUnique({
    where: { userId },
    select: {
      approvalRequests: true,
      uploadSuccesses: true,
      uploadFailures: true,
      accountIssues: true,
    },
  });
  if (!prefs) return true;

  return prefs[prefKey];
}

/**
 * Record an email send attempt. Best-effort: a logging failure must never
 * break the actual email flow.
 */
async function logEmail(
  userId: string,
  type: NotificationType,
  email: string,
  subject: string,
  status: "sent" | "failed" | "skipped"
): Promise<void> {
  try {
    await db.emailLog.create({
      data: {
        userId,
        type,
        email,
        subject,
        status,
        provider: "resend",
        sentAt: status === "sent" ? new Date() : null,
      },
    });
  } catch (err) {
    console.error("[email] Failed to write EmailLog:", (err as Error).message);
  }
}

/**
 * Render a React Email template to HTML and send it via Resend, then record the
 * attempt in `email_logs`. Never throws — returns a result flag so callers in
 * background jobs can branch without try/catch.
 */
export async function sendEmail({
  to,
  subject,
  react,
  type,
  userId,
}: SendEmailArgs): Promise<SendEmailResult> {
  if (userId) {
    const enabled = await isNotificationEnabled(userId, type);
    if (!enabled) {
      await logEmail(userId, type, to, subject, "skipped");
      return { ok: true, skipped: true };
    }
  }

  let html: string;
  try {
    html = await render(react);
  } catch (err) {
    const error = `Failed to render email: ${(err as Error).message}`;
    console.error("[email]", error);
    if (userId) await logEmail(userId, type, to, subject, "failed");
    return { ok: false, error };
  }

  try {
    const { error } = await resend.emails.send({
      from: EMAIL_FROM,
      to,
      subject,
      html,
    });
    if (error) {
      console.error("[email] Resend error:", error.message);
      if (userId) await logEmail(userId, type, to, subject, "failed");
      return { ok: false, error: error.message };
    }
  } catch (err) {
    const error = (err as Error).message;
    console.error("[email] Send threw:", error);
    if (userId) await logEmail(userId, type, to, subject, "failed");
    return { ok: false, error };
  }

  if (userId) await logEmail(userId, type, to, subject, "sent");
  return { ok: true };
}
