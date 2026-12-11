import { timingSafeEqual } from "node:crypto";
import { connection } from "next/server";
import { recheckPendingDomains } from "@/lib/domains/provision";
import { hasInternalSecret } from "@/lib/integrations/internal";

/**
 * Finishes store addresses still "Setting up" (usually waiting for Vercel to
 * see the _vercel TXT record). Call every few minutes: Vercel Cron sends
 * "Authorization: Bearer <CRON_SECRET>"; other schedulers can send
 * x-internal-secret.
 */
function hasCronSecret(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const given = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!secret || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(req: Request) {
  await connection();
  if (!hasCronSecret(req) && !hasInternalSecret(req)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const result = await recheckPendingDomains();
  return Response.json({ ok: true, ...result }, { headers: { "Cache-Control": "no-store" } });
}
