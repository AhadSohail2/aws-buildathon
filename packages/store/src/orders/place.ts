import { withTenant, type OrderConfirmationStatus, type OrderSource } from "@crackastore/db";
import { CITIES, matchCity } from "../cities";
import { deliveryFor } from "../delivery";
import { fromJson } from "../json";
import { normalisePkMobile } from "../phone";
import type { ProductArt } from "../types";
import {
  CreateOrderError,
  createOrderInTx,
  type CreateOrderErrorCode,
  type CreateOrderLineInput,
  type CreateOrderResult,
} from "./create";

export type PlaceCodOrderLine = {
  productId: string;
  /** `"Color · Size"` when the product has options; otherwise `""`. */
  variant: string;
  qty: number;
};

export type PlaceCodOrderInput = {
  phone: string;
  name: string;
  address: string;
  city: string;
  lines: PlaceCodOrderLine[];
  source?: OrderSource;
  /**
   * WhatsApp shopper orders should pass `confirmed` so they land in Confirmed
   * without a second confirmation thread.
   */
  confirmationStatus?: OrderConfirmationStatus;
  internalNote?: string | null;
};

export type PlaceCodOrderResult =
  | { ok: true; order: CreateOrderResult }
  | { ok: false; error: string; code: CreateOrderErrorCode };

type ColorOption = { name: string; hex?: string; art?: ProductArt };

function artForVariant(
  product: { colors: unknown; art: unknown },
  variant: string,
): unknown {
  const colors = fromJson<ColorOption[]>(product.colors) ?? [];
  const colorName = variant.split(" · ")[0]?.trim();
  return (
    (colorName && colors.find((c) => c.name === colorName)?.art) ||
    fromJson<ProductArt>(product.art) ||
    { base: "#2D6A6A", stripe: "#DAD7C8" }
  );
}

/**
 * Place a COD order from already-resolved product lines (WhatsApp customer flow).
 * Validates customer fields, loads live price/stock, then creates via createOrderInTx.
 */
export async function placeCodOrder(
  tenantId: string,
  input: PlaceCodOrderInput,
): Promise<PlaceCodOrderResult> {
  const phone = normalisePkMobile(input.phone);
  if (!phone) return { ok: false, error: "Enter a valid Pakistani mobile number.", code: "bad_phone" };

  const name = String(input.name ?? "").trim();
  if (name.length < 2 || name.length > 80) {
    return { ok: false, error: "Customer name must be 2–80 characters.", code: "bad_name" };
  }

  const address = String(input.address ?? "").trim();
  if (address.length < 8 || address.length > 300) {
    return { ok: false, error: "Address must be 8–300 characters.", code: "bad_address" };
  }

  const cityInput = String(input.city ?? "").trim();
  const cityMatch =
    matchCity(cityInput) ??
    ((CITIES as readonly string[]).includes(cityInput) ? cityInput : null);
  if (!cityInput || !cityMatch) {
    return { ok: false, error: "City must be one we deliver to (e.g. Lahore).", code: "bad_city" };
  }

  if (!Array.isArray(input.lines) || !input.lines.length) {
    return { ok: false, error: "Add at least one item.", code: "empty" };
  }

  const source: OrderSource = input.source ?? "whatsapp";
  const confirmationStatus: OrderConfirmationStatus =
    input.confirmationStatus ?? (source === "whatsapp" ? "confirmed" : "none");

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
      if (!tenant) return { ok: false as const, error: "Store not found", code: "unavailable" as const };

      const lines: CreateOrderLineInput[] = [];
      for (const item of input.lines) {
        const qty = Number(item.qty);
        if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
          return {
            ok: false as const,
            error: "Quantity must be a whole number from 1 to 99.",
            code: "unavailable" as const,
          };
        }

        const product = await tx.product.findFirst({
          where: { id: item.productId },
          select: {
            id: true,
            name: true,
            sku: true,
            price: true,
            stock: true,
            status: true,
            weightGrams: true,
            colors: true,
            art: true,
          },
        });
        if (!product || product.status !== "active") {
          return {
            ok: false as const,
            error: "That product is no longer available.",
            code: "unavailable" as const,
          };
        }
        if (product.stock < qty) {
          return {
            ok: false as const,
            error: `Only ${product.stock} ${product.name} left.`,
            code: "out_of_stock" as const,
          };
        }

        const variant = String(item.variant ?? "").trim();
        const unitWeight = product.weightGrams > 0 ? product.weightGrams : 700;
        lines.push({
          productId: product.id,
          name: product.name,
          variant,
          sku: product.sku,
          qty,
          unitPrice: product.price,
          art: artForVariant(product, variant),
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
        confirmationStatus,
        internalNote: input.internalNote ?? null,
        deliveryFee,
        minOrder: tenant.minOrder,
        codLimit: tenant.codLimit,
      });

      return { ok: true as const, order };
    });
  } catch (e) {
    if (e instanceof CreateOrderError) {
      return { ok: false, error: e.message, code: e.code };
    }
    throw e;
  }
}
