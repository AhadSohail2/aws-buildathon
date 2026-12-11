import { bearer, handle, hasInternalSecret, json } from "@/lib/api/http";
import { expireAllDue } from "@/lib/supply/rfq";

/**
 * Closes RFQs whose quote deadline has passed. Call on a schedule: Vercel
 * Cron sends "Authorization: Bearer <CRON_SECRET>"; other pingers can send
 * x-internal-secret. RFQs are also checked whenever they are read.
 */
export const GET = handle(async (req: Request) => {
  const cron = process.env.CRON_SECRET;
  const ok = (cron && bearer(req) === cron) || hasInternalSecret(req);
  if (!ok) return json({ error: "Unauthorized" }, 401);
  return json({ ok: true, ...(await expireAllDue()) });
});
