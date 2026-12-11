import { handle, json, readJson, requireMerchant } from "@/lib/api/http";
import { presentOrder } from "@/lib/supply/present";
import { updateOrderStatus } from "@/lib/supply/purchaseOrders";

/** PATCH { status: "confirmed_by_supplier" | "shipped" | "received" | "cancelled" } */
export const PATCH = handle(async (req: Request, { params }: RouteContext<"/api/supply/purchase-orders/[id]/status">) => {
  const ctx = await requireMerchant(req);
  const { id } = await params;
  return json({ order: presentOrder(await updateOrderStatus(ctx, id, await readJson(req))) });
});
