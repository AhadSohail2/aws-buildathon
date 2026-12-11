import { handle, json, requireMerchant } from "@/lib/api/http";
import { presentOrder } from "@/lib/supply/present";
import { listPurchaseOrders } from "@/lib/supply/purchaseOrders";
import { PO_STATUSES } from "@/lib/supply/schemas";

/** GET ?status= */
export const GET = handle(async (req: Request) => {
  const ctx = await requireMerchant(req);
  const s = new URL(req.url).searchParams.get("status");
  const orders = await listPurchaseOrders(ctx, { status: PO_STATUSES.find((x) => x === s) });
  return json({ orders: orders.map(presentOrder) });
});
