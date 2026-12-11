import "server-only";

import { withTenant, type Tx } from "@crackastore/db";
import { cookies } from "next/headers";
import { fromJson } from "../data/json";
import type { Cart, CartLine, ProductArt, ProductImage, ProductOption, Tenant } from "../data/types";

/** A cart line with what the storefront needs to show it: link and photo. */
export interface StoreCartLine extends CartLine {
  slug: string;
  image?: ProductImage;
  /** Units the store still has, to cap the quantity stepper. */
  stock: number;
}

export interface StoreCart extends Cart {
  lines: StoreCartLine[];
}

/** One cart per store per browser; the cookie holds only an opaque id. */
export const cartCookie = (tenantId: string) => `kb_cart_${tenantId}`;

export async function readCartId(tenantId: string): Promise<string | undefined> {
  return (await cookies()).get(cartCookie(tenantId))?.value;
}

export async function loadCartLines(tx: Tx, cartId: string) {
  const cart = await tx.cart.findUnique({ where: { id: cartId }, include: { lines: true } });
  if (!cart) return [];
  const products = await tx.product.findMany({ where: { id: { in: cart.lines.map((l) => l.productId) }, status: "active" } });
  return cart.lines.flatMap((l) => {
    const p = products.find((x) => x.id === l.productId);
    if (!p) return [];
    const colors = fromJson<ProductOption[]>(p.colors) ?? [];
    const colorName = l.variant.split(" · ")[0];
    const art = colors.find((c) => c.name === colorName)?.art ?? fromJson<ProductArt>(p.art);
    return [{ line: l, product: p, art }];
  });
}

export async function getCart(tenant: Tenant): Promise<StoreCart> {
  const empty: StoreCart = { lines: [], deliveryFee: tenant.delivery.fee, freeDeliveryOver: tenant.delivery.freeOver };
  const cartId = await readCartId(tenant.id);
  if (!cartId) return empty;
  const rows = await withTenant(tenant.id, (tx) => loadCartLines(tx, cartId));
  return {
    ...empty,
    lines: rows.map(({ line, product, art }) => ({
      productId: product.id, name: product.name, variant: line.variant, qty: line.qty, unitPrice: product.price, art,
      slug: product.slug, image: (fromJson<ProductImage[]>(product.images) ?? [])[0], stock: product.stock,
    })),
  };
}

/** Delivery fee after the free-delivery rule. */
export function deliveryFor(subtotal: number, tenant: Pick<Tenant, "delivery">): number {
  if (subtotal === 0) return 0;
  return tenant.delivery.freeOver > 0 && subtotal >= tenant.delivery.freeOver ? 0 : tenant.delivery.fee;
}
