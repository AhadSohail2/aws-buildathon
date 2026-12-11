import { prisma, withTenant, type PrismaClient } from "@crackastore/db";
import { Resend } from "resend";

const rs = (paisa: number) => `Rs ${(paisa / 100).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;

async function send(to: string, subject: string, text: string) {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.info(`[email:dev] to=${to} subject="${subject}"\n${text}`);
    return;
  }
  const { error } = await new Resend(key).emails.send({ from: process.env.EMAIL_FROM ?? "CrackAStore <onboarding@resend.dev>", to, subject, text });
  if (error) console.error("[worker] daily summary email failed", error.message);
}

/** Evening email for stores that opted in: today's orders, COD, deliveries, returns. */
export async function sendDailySummaries(client: PrismaClient = prisma(), now = new Date()): Promise<number> {
  // "Today" in Pakistan time (UTC+5, no DST), whatever the server's zone.
  const pk = new Date(now.getTime() + 5 * 3_600_000);
  pk.setUTCHours(0, 0, 0, 0);
  const start = new Date(pk.getTime() - 5 * 3_600_000);
  const tenants = await client.tenant.findMany({
    where: { notifyDailySummary: true },
    select: { id: true, name: true, memberships: { where: { role: "owner" }, select: { user: { select: { email: true } } } } },
  });
  let sent = 0;
  for (const t of tenants) {
    const s = await withTenant(
      t.id,
      async (tx) => {
        const today = await tx.order.findMany({
          where: { placedAt: { gte: start }, status: { not: "cancelled" } },
          select: { deliveryFee: true, lines: { select: { qty: true, unitPrice: true } } },
        });
        const [delivered, returned, toConfirm] = await Promise.all([
          tx.shipmentEvent.count({ where: { title: "Delivered", status: "done", at: { gte: start } } }),
          tx.order.count({ where: { status: "returned", placedAt: { gte: new Date(start.getTime() - 14 * 86_400_000) } } }),
          tx.order.count({ where: { status: "pending", packed: false } }),
        ]);
        const cod = today.reduce((sum, o) => sum + o.deliveryFee + o.lines.reduce((a, l) => a + l.qty * l.unitPrice, 0), 0);
        return { orders: today.length, cod, delivered, returned, toConfirm };
      },
      client,
    );
    const text = [
      `${t.name} today:`,
      `• ${s.orders} new orders worth ${rs(s.cod)} cash on delivery`,
      `• ${s.delivered} delivered`,
      `• ${s.toConfirm} waiting for you to confirm`,
      s.returned ? `• ${s.returned} returns in the last two weeks` : "",
    ]
      .filter(Boolean)
      .join("\n");
    for (const m of t.memberships) {
      await send(m.user.email, `${t.name}: ${s.orders} orders today`, text);
      sent++;
    }
  }
  return sent;
}
