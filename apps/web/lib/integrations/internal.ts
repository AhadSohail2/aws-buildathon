import "server-only";

import { timingSafeEqual } from "node:crypto";
import { appUrl } from "@crackastore/auth/urls";

/** Calls between our own apps carry INTERNAL_API_SECRET in x-internal-secret. */
export function hasInternalSecret(req: Request): boolean {
  const secret = process.env.INTERNAL_API_SECRET;
  const given = req.headers.get("x-internal-secret") ?? "";
  if (!secret || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Tell the Supply Chain app a product just went low, so it can draft an RFQ
 * for the owner to approve. Supply ignores it unless the merchant turned the
 * Store integration on there. Best effort: never blocks a stock change.
 */
export async function notifySupplyLowStock(e: { tenantId: string; productId: string; stock: number; lowStockAt: number }) {
  const secret = process.env.INTERNAL_API_SECRET;
  if (!secret) return;
  try {
    await fetch(`${appUrl("supplyChain")}/api/supply/events/stock-low`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-internal-secret": secret },
      body: JSON.stringify({ merchantId: e.tenantId, productId: e.productId, currentStock: e.stock, threshold: e.lowStockAt }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    console.warn("supply stock-low event failed", error instanceof Error ? error.message : error);
  }
}
