import { apiKeyCtx, handle, hasInternalSecret, json, readJson, sessionCtx } from "@/lib/api/http";
import type { SupplyCtx } from "@/lib/supply/context";
import { handleStockLow } from "@/lib/supply/lowStock";
import { stockLowInput } from "@/lib/supply/schemas";

/**
 * From the Store (x-internal-secret + merchantId), or any app with a
 * merchant API key: { productId, currentStock, threshold }. Creates a draft
 * RFQ; nothing is sent until the owner approves.
 */
export const POST = handle(async (req: Request) => {
  const body = stockLowInput.parse(await readJson(req));
  let ctx: SupplyCtx | null;
  if (hasInternalSecret(req) && body.merchantId) {
    ctx = { merchantId: body.merchantId, source: "store", actor: "system", actorName: "Store" };
  } else {
    ctx = (await apiKeyCtx(req)) ?? (await sessionCtx());
  }
  if (!ctx) return json({ error: "Unauthorized" }, 401);
  // A low-stock alert is raised by the system, whoever relays it.
  return json(await handleStockLow({ ...ctx, actor: "system" }, body), 202);
});
