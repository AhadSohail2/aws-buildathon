import { prisma } from "@crackastore/db";
import { Resend } from "resend";

export type NotifyNewOrderInput = {
  tenantId: string;
  storeName: string;
  orderNumber: number;
  /** Total in paisa (subtotal + delivery). */
  totalPaisa: number;
  customerName: string;
  city: string;
};

function formatRs(paisa: number): string {
  return `Rs ${(Math.round(paisa) / 100).toLocaleString("en-PK", { maximumFractionDigits: 2 })}`;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

async function sendMail(message: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM ?? "CrackAStore <onboarding@resend.dev>";
  if (!key) {
    console.info(`\n[email:dev] to=${message.to} subject="${message.subject}"\n${message.text}\n`);
    return;
  }
  const { error } = await new Resend(key).emails.send({
    from,
    to: message.to,
    subject: message.subject,
    text: message.text,
    html: message.html,
  });
  if (error) {
    console.error("[email] new-order notify failed", error.message);
  }
}

/**
 * Email store owners about a new COD order when the tenant opted in.
 * Safe to call from checkout or the WhatsApp worker — never throws to the caller.
 */
export async function notifyNewOrderOwners(input: NotifyNewOrderInput): Promise<void> {
  try {
    const tenant = await prisma().tenant.findUnique({
      where: { id: input.tenantId },
      select: { notifyNewOrder: true },
    });
    if (!tenant?.notifyNewOrder) return;

    const owners = await prisma().membership.findMany({
      where: { tenantId: input.tenantId, role: "owner" },
      include: { user: { select: { email: true } } },
    });
    if (!owners.length) return;

    const total = formatRs(input.totalPaisa);
    const appUrl = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
    const orderUrl = `${appUrl}/admin/orders/${input.orderNumber}`;
    const subject = `New COD order #${input.orderNumber} · ${total}`;
    const text =
      `${input.customerName} in ${input.city} placed order #${input.orderNumber} ` +
      `for ${total} (cash on delivery).\n${orderUrl}`;
    const html = `<!doctype html><html><body style="margin:0;background:#F5F0E6;font-family:Arial,sans-serif;color:#14201B">
<div style="max-width:520px;margin:0 auto;padding:32px 24px">
<p style="font-family:Georgia,serif;font-size:22px;font-weight:600;margin:0 0 24px">CrackAStore<span style="color:#F4A62A">.</span></p>
<div style="background:#FFFCF5;border:1px solid #E4DCCB;border-radius:20px;padding:28px">
<h1 style="font-family:Georgia,serif;font-size:24px;margin:0 0 12px">New order #${input.orderNumber}</h1>
<p style="font-size:15px;line-height:22px;margin:0">${escapeHtml(input.customerName)} in ${escapeHtml(input.city)} ordered from ${escapeHtml(input.storeName)}. Collect ${escapeHtml(total)} on delivery.</p>
<p style="margin:28px 0"><a href="${escapeHtml(orderUrl)}" style="background:#14201B;color:#F5F0E6;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:600">Open order</a></p>
</div></div></body></html>`;

    await Promise.all(
      owners.map((o) =>
        sendMail({
          to: o.user.email,
          subject,
          text,
          html,
        }),
      ),
    );
  } catch (error) {
    console.error(
      "[email] notifyNewOrderOwners failed",
      error instanceof Error ? error.message : error,
    );
  }
}
