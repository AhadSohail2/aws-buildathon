/**
 * Demo data (made up, and marked isDemo so the UI labels it): four
 * suppliers of lawn suits / kameez fabric and one low-stock product.
 * Safe to run twice.
 */
import { db, type SupplyCtx } from "./context";
import { logEvent } from "./events";
import { getSettings } from "./products";

export const DEMO_SUPPLIERS = [
  {
    key: "quick",
    name: "Ali Traders",
    phone: "+923001110001",
    city: "Lahore",
    language: "roman_urdu" as const,
    categories: ["lawn suits", "kameez fabric"],
    notes: "Demo: replies fast with a final price.",
    lastPrice: 79000,
    minOrderQty: 100,
    leadTimeDays: 3,
  },
  {
    key: "negotiates",
    name: "Bilal Fabrics",
    phone: "+923211110002",
    city: "Faisalabad",
    language: "roman_urdu" as const,
    categories: ["lawn suits", "kameez fabric", "cotton"],
    notes: "Demo: opens high, comes down after a counter-offer.",
    lastPrice: 82000,
    minOrderQty: 50,
    leadTimeDays: 5,
  },
  {
    key: "declines",
    name: "Karachi Lawn House",
    phone: "+923331110003",
    city: "Karachi",
    language: "english" as const,
    categories: ["lawn suits"],
    notes: "Demo: out of stock this season.",
    lastPrice: 80000,
    minOrderQty: 100,
    leadTimeDays: 6,
  },
  {
    key: "silent",
    name: "Madina Cloth House",
    phone: "+923451110004",
    city: "Faisalabad",
    language: "urdu" as const,
    categories: ["kameez fabric"],
    notes: "Demo: never replies.",
    lastPrice: 81000,
    minOrderQty: 100,
    leadTimeDays: 4,
  },
] as const;

export const DEMO_PRODUCT = {
  name: "Blue lawn kameez",
  variant: "medium",
  sku: "DEMO-BLK-M",
  stock: 3,
  lowStockAt: 10,
  reorderQty: 200,
  targetPrice: 76000,
  maxPrice: 80000,
};

/** Seeds the demo for one merchant. quoteWindowMinutes keeps the demo short. */
export async function seedDemo(ctx: SupplyCtx, opts: { quoteWindowMinutes?: number } = {}) {
  return db(ctx, async (tx) => {
    await getSettings(tx, ctx.merchantId);
    await tx.supplySettings.update({
      where: { tenantId: ctx.merchantId },
      data: {
        deliveryCity: "Lahore",
        deliveryAddress: "Demo warehouse, 12 Main Boulevard, Gulberg",
        ...(opts.quoteWindowMinutes ? { quoteWindowMinutes: opts.quoteWindowMinutes } : {}),
      },
    });

    let product = await tx.supplyProduct.findFirst({ where: { isDemo: true, sku: DEMO_PRODUCT.sku } });
    product = product
      ? await tx.supplyProduct.update({ where: { id: product.id }, data: { stock: DEMO_PRODUCT.stock, lowStockAt: DEMO_PRODUCT.lowStockAt } })
      : await tx.supplyProduct.create({ data: { tenantId: ctx.merchantId, ...DEMO_PRODUCT, isDemo: true } });

    const suppliers = [];
    for (const s of DEMO_SUPPLIERS) {
      const supplier = await tx.supplier.upsert({
        where: { tenantId_phone: { tenantId: ctx.merchantId, phone: s.phone } },
        create: {
          tenantId: ctx.merchantId,
          name: s.name,
          phone: s.phone,
          city: s.city,
          language: s.language,
          categories: [...s.categories],
          notes: s.notes,
          isDemo: true,
        },
        update: {},
      });
      await tx.supplierProduct.upsert({
        where: { supplierId_productId: { supplierId: supplier.id, productId: product.id } },
        create: {
          tenantId: ctx.merchantId,
          supplierId: supplier.id,
          productId: product.id,
          lastPrice: s.lastPrice,
          minOrderQty: s.minOrderQty,
          leadTimeDays: s.leadTimeDays,
        },
        update: {},
      });
      suppliers.push({ key: s.key, id: supplier.id, name: supplier.name, phone: supplier.phone });
    }
    await logEvent(tx, ctx, { kind: "demo_seeded", message: "Demo data loaded (4 suppliers, 1 low-stock product)" });
    return { product, suppliers };
  });
}
