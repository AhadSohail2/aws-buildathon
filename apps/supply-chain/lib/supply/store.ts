/**
 * Store integration (optional, per merchant). Supply works without the
 * Store; when the merchant turns the integration on, received stock is sent
 * to the Store's endpoint:
 *   POST {platform}/api/store/events/stock-received { merchantId, productId, quantity, reference }
 */
import { appUrl } from "@crackastore/auth/urls";
import type { SupplyCtx } from "./context";

export function storeUrl(): string {
  return (process.env.STORE_URL?.trim() || appUrl("platform")).replace(/\/$/, "");
}

export async function pushStockReceived(
  ctx: SupplyCtx,
  p: { storeProductId: string; quantity: number; reference: string },
): Promise<{ ok: boolean; error?: string }> {
  const secret = process.env.INTERNAL_API_SECRET;
  if (!secret) return { ok: false, error: "INTERNAL_API_SECRET is not set" };
  try {
    const res = await fetch(`${storeUrl()}/api/store/events/stock-received`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-internal-secret": secret },
      body: JSON.stringify({ merchantId: ctx.merchantId, productId: p.storeProductId, quantity: p.quantity, reference: p.reference }),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) return { ok: true };
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    return { ok: false, error: body.error ?? `Store answered ${res.status}` };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Store unreachable" };
  }
}
