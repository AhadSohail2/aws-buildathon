import "server-only";

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { Resend } from "resend";

export interface EmailMessage {
  to: string;
  subject: string;
  /** Plain text is required; HTML is optional. */
  text: string;
  html?: string;
}

let client: Resend | null = null;

/**
 * Send transactional email through Resend. With no RESEND_API_KEY (local dev)
 * the message is printed to the server console instead, so auth flows still
 * work without an account.
 */
export async function sendEmail(message: EmailMessage): Promise<{ id: string | null }> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM ?? "CrackAStore <onboarding@resend.dev>";

  if (!key) {
    console.info(`\n[email:dev] to=${message.to} subject="${message.subject}"\n${message.text}\n`);
    await writeDevMail(message);
    return { id: null };
  }

  client ??= new Resend(key);
  const { data, error } = await client.emails.send({
    from,
    to: message.to,
    subject: message.subject,
    text: message.text,
    html: message.html,
  });
  if (error) {
    // Don't take the request down over an email; log for error tracking.
    console.error("[email] Resend failed", error.name, error.message);
    return { id: null };
  }
  return { id: data?.id ?? null };
}

/**
 * Development only (no RESEND_API_KEY): keep a copy of each email in
 * <app folder>/.dev-mail (apps/web/.dev-mail for the platform) so you, and the
 * E2E tests, can open confirmation links.
 */
async function writeDevMail(message: EmailMessage) {
  if (process.env.NODE_ENV === "production" && !process.env.DEV_MAIL_DIR) return;
  try {
    const dir = path.resolve(/* turbopackIgnore: true */ process.env.DEV_MAIL_DIR ?? path.join(/* turbopackIgnore: true */ process.cwd(), ".dev-mail"));
    await mkdir(/* turbopackIgnore: true */ dir, { recursive: true });
    const safeTo = message.to.replace(/[^a-z0-9@.+-]/gi, "_");
    await writeFile(/* turbopackIgnore: true */ path.join(/* turbopackIgnore: true */ dir, `${Date.now()}-${safeTo}.json`), JSON.stringify({ ...message, at: new Date().toISOString() }, null, 2));
  } catch {
    // A dev convenience must never break the request.
  }
}

const escape = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Minimal branded HTML wrapper; all interpolated values are escaped. */
export function emailLayout({ heading, body, cta }: { heading: string; body: string; cta?: { label: string; url: string } }) {
  const button = cta
    ? `<p style="margin:28px 0"><a href="${escape(cta.url)}" style="background:#14201B;color:#F5F0E6;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:600">${escape(cta.label)}</a></p>`
    : "";
  return `<!doctype html><html><body style="margin:0;background:#F5F0E6;font-family:Arial,sans-serif;color:#14201B">
<div style="max-width:520px;margin:0 auto;padding:32px 24px">
<p style="font-family:Georgia,serif;font-size:22px;font-weight:600;margin:0 0 24px">CrackAStore<span style="color:#F4A62A">.</span></p>
<div style="background:#FFFCF5;border:1px solid #E4DCCB;border-radius:20px;padding:28px">
<h1 style="font-family:Georgia,serif;font-size:24px;margin:0 0 12px">${escape(heading)}</h1>
<p style="font-size:15px;line-height:22px;margin:0">${escape(body)}</p>${button}
</div></div></body></html>`;
}
