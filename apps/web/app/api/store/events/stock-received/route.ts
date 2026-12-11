import { withTenant } from "@crackastore/db";
import { changeStock } from "@/lib/catalog/inventory";
import { hasInternalSecret } from "@/lib/integrations/internal";

/**
 * From the Supply Chain app when a purchase order is received:
 * { merchantId, productId, quantity, reference } (x-internal-secret).
 * Adds the stock with an inventory entry ("received", note = PO number).
 * Sending the same reference twice adds the stock once.
 */
export async function POST(req: Request) {
  if (!hasInternalSecret(req)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const merchantId = typeof body?.merchantId === "string" ? body.merchantId : "";
  const productId = typeof body?.productId === "string" ? body.productId : "";
  const quantity = Number(body?.quantity);
  const reference = typeof body?.reference === "string" ? body.reference.trim().slice(0, 100) : "";
  if (!merchantId || !productId || !reference || !Number.isInteger(quantity) || quantity <= 0 || quantity > 1_000_000) {
    return Response.json({ error: "merchantId, productId, reference and a positive whole quantity are required" }, { status: 400 });
  }
  const note = `Supply Chain ${reference}`;

  const result = await withTenant(merchantId, async (tx) => {
    const already = await tx.inventoryEvent.findFirst({ where: { productId, reason: "received", note }, select: { stockAfter: true } });
    if (already) return { stock: already.stockAfter, duplicate: true };
    const stock = await changeStock(tx, { tenantId: merchantId, productId, reason: "received", delta: quantity, note, actor: "Supply Chain" });
    return stock === null ? null : { stock, duplicate: false };
  });
  if (!result) return Response.json({ error: "Product not found in this store" }, { status: 404 });
  return Response.json({ ok: true, ...result });
}
