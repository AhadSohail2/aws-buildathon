import {
  withTenant,
  type OrderConfirmationStatus,
  type OrderSource,
  type Tx,
} from "@crackastore/db";
import { matchCity } from "../cities";
import { deliveryFor } from "../delivery";
import { changeStock } from "../inventory";
import { fromJson, toJson } from "../json";
import { normalisePkMobile } from "../phone";
import type { ProductArt } from "../types";

export type CreateOrderErrorCode =
  | "blocked"
  | "out_of_stock"
  | "min_order"
  | "cod_limit"
  | "bad_city"
  | "bad_address"
  | "bad_phone"
  | "bad_name"
  | "unavailable"
  | "empty";

export class CreateOrderError extends Error {
  readonly code: CreateOrderErrorCode;

  constructor(message: string, code: CreateOrderErrorCode = "unavailable") {
    super(message);
    this.name = "CreateOrderError";
    this.code = code;
  }
}

export type CreateOrderLineInput = {
  productId: string;
  name: string;
  variant: string;
  sku: string;
  qty: number;
  unitPrice: number;
  art: unknown;
  /** Total grams for this line (qty × unit weight). */
  weightGrams: number;
};

export type CreateOrderInTxInput = {
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  cityInput: string;
  cityMatch: string | null;
  storeName: string;
  lines: CreateOrderLineInput[];
  source: OrderSource;
  /** Defaults to none. WhatsApp shopper orders pass confirmed so they skip re-confirm. */
  confirmationStatus?: OrderConfirmationStatus;
  internalNote?: string | null;
  deliveryFee: number;
  minOrder: number;
  codLimit: number;
};

export type CreateOrderResult = {
  id: string;
  number: number;
  total: number;
  deliveryFee: number;
  subtotal: number;
};

function formatRs(paisa: number): string {
  return `Rs ${(paisa / 100).toLocaleString("en-PK", { maximumFractionDigits: 2 })}`;
}

/**
 * Shared order create body. Caller supplies resolved lines and fees.
 * Does not delete a cart — storefront does that after this returns.
 */
export async function createOrderInTx(
  tx: Tx,
  tenantId: string,
  input: CreateOrderInTxInput,
): Promise<CreateOrderResult> {
  if (!input.lines.length) throw new CreateOrderError("Add at least one item.", "empty");

  if (
    await tx.customerProfile.findFirst({
      where: { phone: input.customerPhone, blocked: true },
      select: { id: true },
    })
  ) {
    throw new CreateOrderError(
      "We can’t take cash on delivery orders from this number. Please contact the store.",
      "blocked",
    );
  }

  for (const line of input.lines) {
    const product = await tx.product.findFirst({
      where: { id: line.productId },
      select: { stock: true, name: true, status: true },
    });
    if (!product || product.status !== "active") {
      throw new CreateOrderError(`${line.name} is no longer available.`, "unavailable");
    }
    if (product.stock < line.qty) {
      throw new CreateOrderError(`Only ${product.stock} ${product.name} left.`, "out_of_stock");
    }
  }

  const subtotal = input.lines.reduce((s, l) => s + l.qty * l.unitPrice, 0);
  if (subtotal < input.minOrder) {
    throw new CreateOrderError(`The minimum order is ${formatRs(input.minOrder)}.`, "min_order");
  }
  if (subtotal + input.deliveryFee > input.codLimit) {
    throw new CreateOrderError(
      `Cash on delivery is available up to ${formatRs(input.codLimit)}. Please remove an item or contact the store.`,
      "cod_limit",
    );
  }

  const { nextOrderNumber } = await tx.tenant.update({
    where: { id: tenantId },
    data: { nextOrderNumber: { increment: 1 }, testOrderPlaced: true },
    select: { nextOrderNumber: true },
  });
  const number = nextOrderNumber - 1;
  const now = new Date();
  const weightGrams = Math.max(
    1,
    input.lines.reduce((s, l) => s + l.weightGrams, 0),
  );

  const order = await tx.order.create({
    data: {
      tenantId,
      number,
      placedAt: now,
      customerName: input.customerName,
      customerPhone: input.customerPhone,
      customerCity: input.cityMatch ?? input.cityInput,
      customerAddress: input.customerAddress,
      cityInput: input.cityInput,
      cityMatch: input.cityMatch,
      deliveryFee: input.deliveryFee,
      source: input.source,
      confirmationStatus: input.confirmationStatus ?? "none",
      weightGrams,
      internalNote: input.internalNote?.trim().slice(0, 1000) || null,
      lines: {
        create: input.lines.map((l) => ({
          tenantId,
          productId: l.productId,
          name: l.name,
          variant: l.variant,
          sku: l.sku,
          qty: l.qty,
          unitPrice: l.unitPrice,
          art: toJson(l.art),
        })),
      },
      events: {
        create: [
          { tenantId, position: 0, title: "Order placed", at: now, status: "done" },
          { tenantId, position: 1, title: `Packed at ${input.storeName}`, status: "current" },
          { tenantId, position: 2, title: "Ready to ship", status: "upcoming" },
          { tenantId, position: 3, title: "Out for delivery", status: "upcoming" },
          { tenantId, position: 4, title: "Delivered · pay rider", status: "upcoming" },
        ],
      },
    },
  });

  for (const line of input.lines) {
    await changeStock(tx, {
      tenantId,
      productId: line.productId,
      delta: -line.qty,
      reason: "sold",
      orderNumber: number,
    });
    await tx.product.update({
      where: { id: line.productId },
      data: { sold30d: { increment: line.qty } },
    });
  }

  return {
    id: order.id,
    number,
    subtotal,
    deliveryFee: input.deliveryFee,
    total: subtotal + input.deliveryFee,
  };
}

export type ManualOrderItemInput = {
  /** Product name or SKU. */
  product: string;
  qty: number;
  /** Required when the product has more than one colour or size. */
  variant?: string;
};

export type CreateManualOrderInput = {
  phone: string;
  name: string;
  address: string;
  city: string;
  items: ManualOrderItemInput[];
  notes?: string | null;
  source?: "whatsapp" | "manual";
};

export type CreateManualOrderResult =
  | { ok: true; order: CreateOrderResult; lines: Array<{ name: string; sku: string; variant: string; qty: number; unitPrice: number }> }
  | { ok: false; error: string; candidates?: Array<{ sku: string; name: string; stock: number }> };

type ColorOption = { name: string; hex?: string; art?: ProductArt };

function resolveVariant(
  product: { colors: unknown; sizes: string[]; art: unknown; name: string },
  requested?: string,
): { ok: true; variant: string; art: unknown } | { ok: false; error: string } {
  const colors = fromJson<ColorOption[]>(product.colors) ?? [];
  const sizes = product.sizes ?? [];
  const colorNames = colors.map((c) => c.name).filter(Boolean);
  const needsColor = colorNames.length > 1;
  const needsSize = sizes.length > 1;
  const singleColor = colorNames.length === 1 ? colorNames[0]! : colorNames.length === 0 ? null : null;
  const singleSize = sizes.length === 1 ? sizes[0]! : sizes.length === 0 ? null : null;

  if (!needsColor && !needsSize) {
    const variant =
      requested?.trim() ||
      [singleColor, singleSize].filter(Boolean).join(" · ") ||
      "";
    const art =
      (singleColor && colors.find((c) => c.name === singleColor)?.art) ||
      fromJson<ProductArt>(product.art) ||
      { base: "#2D6A6A", stripe: "#DAD7C8" };
    return { ok: true, variant, art };
  }

  const raw = requested?.trim();
  if (!raw) {
    const parts: string[] = [];
    if (needsColor) parts.push(`colour (${colorNames.join(", ")})`);
    if (needsSize) parts.push(`size (${sizes.join(", ")})`);
    return { ok: false, error: `Pick a ${parts.join(" and ")} for ${product.name}.` };
  }

  const bits = raw.split(/\s*[·|]\s*/).map((s) => s.trim()).filter(Boolean);
  let color = singleColor;
  let size = singleSize;

  if (needsColor) {
    const found = colorNames.find((c) => c.toLowerCase() === bits[0]?.toLowerCase())
      ?? colorNames.find((c) => bits.some((b) => b.toLowerCase() === c.toLowerCase()));
    if (!found) {
      return { ok: false, error: `Unknown colour for ${product.name}. Choose: ${colorNames.join(", ")}.` };
    }
    color = found;
  }
  if (needsSize) {
    const found = sizes.find((s) => s.toLowerCase() === bits[bits.length - 1]?.toLowerCase())
      ?? sizes.find((s) => bits.some((b) => b.toLowerCase() === s.toLowerCase()));
    if (!found) {
      return { ok: false, error: `Unknown size for ${product.name}. Choose: ${sizes.join(", ")}.` };
    }
    size = found;
  }

  const variant = [color, size].filter(Boolean).join(" · ");
  const art =
    (color && colors.find((c) => c.name === color)?.art) ||
    fromJson<ProductArt>(product.art) ||
    { base: "#2D6A6A", stripe: "#DAD7C8" };
  return { ok: true, variant, art };
}

async function resolveProduct(tx: Tx, query: string) {
  const q = query.trim();
  if (!q) return { kind: "none" as const };

  const bySku = await tx.product.findMany({
    where: { status: "active", sku: { equals: q, mode: "insensitive" } },
    take: 5,
  });
  if (bySku.length === 1) return { kind: "one" as const, product: bySku[0]! };
  if (bySku.length > 1) {
    return {
      kind: "many" as const,
      candidates: bySku.map((p) => ({ sku: p.sku, name: p.name, stock: p.stock })),
    };
  }

  const byName = await tx.product.findMany({
    where: { status: "active", name: { contains: q, mode: "insensitive" } },
    orderBy: { name: "asc" },
    take: 5,
  });
  if (byName.length === 1) return { kind: "one" as const, product: byName[0]! };
  if (byName.length > 1) {
    return {
      kind: "many" as const,
      candidates: byName.map((p) => ({ sku: p.sku, name: p.name, stock: p.stock })),
    };
  }
  return { kind: "none" as const };
}

/** Create an order from phone + items (WhatsApp / manual). City must be one we deliver to. */
export async function createManualOrder(
  tenantId: string,
  input: CreateManualOrderInput,
): Promise<CreateManualOrderResult> {
  const phone = normalisePkMobile(input.phone);
  if (!phone) return { ok: false, error: "Enter a valid Pakistani mobile number." };

  const name = String(input.name ?? "").trim();
  if (name.length < 2 || name.length > 80) {
    return { ok: false, error: "Customer name must be 2–80 characters." };
  }
  const address = String(input.address ?? "").trim();
  if (address.length < 8 || address.length > 300) {
    return { ok: false, error: "Address must be 8–300 characters." };
  }
  const cityInput = String(input.city ?? "").trim();
  const cityMatch = matchCity(cityInput);
  if (!cityMatch) return { ok: false, error: "City must be one we deliver to (e.g. Lahore)." };

  if (!Array.isArray(input.items) || !input.items.length) {
    return { ok: false, error: "Add at least one item." };
  }

  const source: OrderSource = input.source === "manual" ? "manual" : "whatsapp";

  try {
    return await withTenant(tenantId, async (tx) => {
      const tenant = await tx.tenant.findUnique({
        where: { id: tenantId },
        select: {
          name: true,
          deliveryFee: true,
          freeDeliveryOver: true,
          minOrder: true,
          codLimit: true,
        },
      });
      if (!tenant) return { ok: false as const, error: "Store not found" };

      const lines: CreateOrderLineInput[] = [];
      for (const item of input.items) {
        const qty = Number(item.qty);
        if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
          return { ok: false as const, error: "Quantity must be a whole number from 1 to 99." };
        }
        const resolved = await resolveProduct(tx, item.product);
        if (resolved.kind === "none") {
          return { ok: false as const, error: `No active product matches “${item.product}”.` };
        }
        if (resolved.kind === "many") {
          return {
            ok: false as const,
            error: `Several products match “${item.product}”. Use the SKU.`,
            candidates: resolved.candidates,
          };
        }
        const product = resolved.product;
        const variant = resolveVariant(product, item.variant);
        if (!variant.ok) return { ok: false as const, error: variant.error };

        const unitWeight = product.weightGrams > 0 ? product.weightGrams : 700;
        lines.push({
          productId: product.id,
          name: product.name,
          variant: variant.variant,
          sku: product.sku,
          qty,
          unitPrice: product.price,
          art: variant.art,
          weightGrams: qty * unitWeight,
        });
      }

      const subtotal = lines.reduce((s, l) => s + l.qty * l.unitPrice, 0);
      const deliveryFee = deliveryFor(subtotal, {
        fee: tenant.deliveryFee,
        freeOver: tenant.freeDeliveryOver,
      });

      const order = await createOrderInTx(tx, tenantId, {
        customerName: name,
        customerPhone: phone,
        customerAddress: address,
        cityInput,
        cityMatch,
        storeName: tenant.name,
        lines,
        source,
        internalNote: input.notes ?? null,
        deliveryFee,
        minOrder: tenant.minOrder,
        codLimit: tenant.codLimit,
      });

      return {
        ok: true as const,
        order,
        lines: lines.map((l) => ({
          name: l.name,
          sku: l.sku,
          variant: l.variant,
          qty: l.qty,
          unitPrice: l.unitPrice,
        })),
      };
    });
  } catch (e) {
    if (e instanceof CreateOrderError) return { ok: false, error: e.message };
    throw e;
  }
}
