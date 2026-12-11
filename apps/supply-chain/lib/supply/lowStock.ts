/**
 * POST /api/supply/events/stock-low from the Store (or any app):
 * updates the product's stock and creates a draft RFQ with its linked
 * suppliers. Nothing is sent until the owner approves.
 */
import { db, type SupplyCtx } from "./context";
import { logEvent } from "./events";
import { toRupees } from "./money";
import { resolveProduct } from "./products";
import { createRfqDraft } from "./rfq";
import { stockLowInput } from "./schemas";

export async function handleStockLow(ctx: SupplyCtx, input: unknown) {
  const v = stockLowInput.parse(input);
  const prep = await db(ctx, async (tx) => {
    const product = await resolveProduct(tx, ctx, v.productId);
    await tx.supplyProduct.update({ where: { id: product.id }, data: { stock: v.currentStock, lowStockAt: v.threshold } });
    const open = await tx.rfq.findFirst({
      where: { productId: product.id, status: { in: ["draft", "awaiting_approval", "sent", "collecting", "negotiating", "ready_for_decision"] } },
      select: { id: true, number: true },
    });
    if (open) {
      await logEvent(tx, ctx, {
        kind: "stock_low",
        rfqId: open.id,
        message: `${product.name} is low (${v.currentStock} left); RFQ-${open.number} is already open`,
      });
      return { product, existing: open, ready: null };
    }
    const links = await tx.supplierProduct.findMany({ where: { productId: product.id } });
    const lastPrices = links.map((l) => l.lastPrice).filter((p): p is number => p != null);
    const target = product.targetPrice ?? (lastPrices.length ? Math.min(...lastPrices) : null);
    const max = product.maxPrice ?? (lastPrices.length ? Math.max(...lastPrices) : null);
    const moq = Math.max(0, ...links.map((l) => l.minOrderQty ?? 0));
    const quantity = Math.max(product.reorderQty ?? v.threshold * 3 - v.currentStock, moq, 1);
    if (target == null || max == null) {
      await logEvent(tx, ctx, {
        kind: "stock_low",
        message: `${product.name} is low (${v.currentStock} left). Set a target and max price on the product to draft an RFQ automatically.`,
      });
      return { product, existing: null, ready: null };
    }
    await logEvent(tx, ctx, { kind: "stock_low", message: `${product.name} is low (${v.currentStock} left, alert at ${v.threshold})` });
    return { product, existing: null, ready: { quantity, target, max: Math.max(max, target) } };
  });

  if (prep.existing) return { created: false, reason: "rfq_already_open", rfqId: prep.existing.id };
  if (!prep.ready) return { created: false, reason: "prices_missing", productId: prep.product.id };

  const neededBy = new Date(Date.now() + 7 * 24 * 3600_000);
  const { rfq, approval } = await createRfqDraft(
    ctx,
    {
      productId: prep.product.id,
      variant: prep.product.variant,
      quantity: prep.ready.quantity,
      neededBy,
      targetPrice: toRupees(prep.ready.target),
      maxPrice: toRupees(prep.ready.max),
    },
    { createdBy: "low_stock" },
  );
  return { created: true, rfqId: rfq.id, rfqNumber: rfq.number, approvalId: approval.id };
}
