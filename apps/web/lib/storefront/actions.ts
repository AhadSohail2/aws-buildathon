"use server";

import { changeStock } from "../catalog/inventory";
import { prisma, withTenant } from "@crackastore/db";
import { createOrderConfirmationInTx } from "@crackastore/store";
import { enqueueOrderConfirmationSend } from "@crackastore/shared";
import { formatMoney } from "@crackastore/ui";
import { cookies, headers } from "next/headers";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { updateTag } from "next/cache";
import { COURIER_CITIES, matchCity } from "../data/couriers";
import { toJson } from "../data/json";
import { emailLayout, sendEmail } from "../email";
import { translator } from "../i18n/messages";
import { rateLimit } from "../rate-limit";
import { cartCookie, deliveryFor, loadCartLines, readCartId } from "./cart";
import { getStore, tags } from "./data";

async function storeFor(host: string) {
  const tenant = await getStore(host);
  if (!tenant) throw new Error("Unknown store");
  return tenant;
}

const cookieOptions = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 30 };

/** Add a product to this store's cart (creating the cart on first add). */
export async function addToCart(host: string, productId: string, variant: string, qty: number): Promise<{ ok: boolean; error?: string }> {
  const tenant = await storeFor(host);
  const amount = Math.max(1, Math.min(99, Math.floor(qty)));
  const existing = await readCartId(tenant.id);

  const result = await withTenant(tenant.id, async (tx) => {
    const product = await tx.product.findFirst({ where: { id: productId, status: "active" } });
    if (!product) return { ok: false as const, error: "This product is no longer available." };
    if (product.stock <= 0) return { ok: false as const, error: "Sold out." };
    const cart = existing ? await tx.cart.findUnique({ where: { id: existing } }) : null;
    const cartId = cart?.id ?? (await tx.cart.create({ data: { tenantId: tenant.id } })).id;
    await tx.cartLine.upsert({
      where: { cartId_productId_variant: { cartId, productId, variant } },
      create: { tenantId: tenant.id, cartId, productId, variant, qty: Math.min(amount, product.stock) },
      update: { qty: { increment: amount } },
    });
    return { ok: true as const, cartId };
  });

  if (!result.ok) return result;
  (await cookies()).set(cartCookie(tenant.id), result.cartId, cookieOptions);
  return { ok: true };
}

/** Set a line's quantity; 0 removes it. */
export async function setCartQty(host: string, productId: string, variant: string, qty: number): Promise<void> {
  const tenant = await storeFor(host);
  const cartId = await readCartId(tenant.id);
  if (!cartId) return;
  await withTenant(tenant.id, async (tx) => {
    const where = { cartId_productId_variant: { cartId, productId, variant } };
    if (qty <= 0) await tx.cartLine.deleteMany({ where: { cartId, productId, variant } });
    else await tx.cartLine.update({ where, data: { qty: Math.min(99, Math.floor(qty)) } });
  });
}

export interface CheckoutState {
  errors?: Partial<Record<"phone" | "name" | "city" | "address" | "form", string>>;
}

const PHONE = /^3\d{9}$/;

/**
 * Place a COD order from the cart. Runs every check on the server again,
 * reserves the next order number atomically, decrements stock, then emails
 * the store owners.
 */
export async function placeOrder(host: string, _prev: CheckoutState, form: FormData): Promise<CheckoutState> {
  const tenant = await storeFor(host);
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip") ?? "local";

  // Honeypot: real people never fill this hidden field.
  if (String(form.get("website") ?? "")) return { errors: { form: "Something went wrong. Please try again." } };
  if (!rateLimit(`checkout:${tenant.id}:${ip}`, 5, 10 * 60_000)) {
    return { errors: { form: "Too many orders from this connection. Please wait a few minutes." } };
  }

  const phoneDigits = String(form.get("phone") ?? "").replace(/\D/g, "").replace(/^92/, "").replace(/^0/, "");
  const name = String(form.get("name") ?? "").trim();
  const cityInput = String(form.get("city") ?? "").trim();
  const address = String(form.get("address") ?? "").trim();

  const tr = translator(tenant.settings.language);
  const errors: NonNullable<CheckoutState["errors"]> = {};
  if (!PHONE.test(phoneDigits)) errors.phone = tr("errPhone");
  if (name.length < 2 || name.length > 80) errors.name = tr("errName");
  if (!cityInput || (!(COURIER_CITIES as readonly string[]).includes(cityInput) && !matchCity(cityInput))) errors.city = tr("errCity");
  if (address.length < 8 || address.length > 300) errors.address = tr("errAddress");
  if (Object.keys(errors).length) return { errors };

  const cartId = await readCartId(tenant.id);
  if (!cartId) return { errors: { form: "Your bag is empty." } };
  const cityMatch = matchCity(cityInput);
  const phone = `+92 ${phoneDigits.slice(0, 3)} ${phoneDigits.slice(3)}`;

  let created: { id: string; number: number; total: number; confirmationId: string | null };
  try {
    created = await withTenant(tenant.id, async (tx) => {
      const rows = await loadCartLines(tx, cartId);
      if (rows.length === 0) throw new CheckoutError("Your bag is empty.");
      // The store blocked this number (fake orders, repeated refusals).
      if (await tx.customerProfile.findFirst({ where: { phone, blocked: true }, select: { id: true } })) {
        throw new CheckoutError("We can’t take cash on delivery orders from this number. Please contact the store.");
      }
      for (const { product, line } of rows) {
        if (product.stock < line.qty) throw new CheckoutError(`Only ${product.stock} ${product.name} left.`);
      }
      const subtotal = rows.reduce((s, r) => s + r.line.qty * r.product.price, 0);
      const deliveryFee = deliveryFor(subtotal, tenant);
      if (subtotal < tenant.settings.minOrder) {
        throw new CheckoutError(`The minimum order is ${formatMoney(tenant.settings.minOrder)}.`);
      }
      if (subtotal + deliveryFee > tenant.settings.codLimit) {
        throw new CheckoutError(`Cash on delivery is available up to ${formatMoney(tenant.settings.codLimit)}. Please remove an item or contact the store.`);
      }

      // tenants has no RLS; the update is scoped by id and returns the reserved number.
      const { nextOrderNumber } = await tx.tenant.update({
        where: { id: tenant.id },
        // The first order also completes "Place a test order" in onboarding.
        data: { nextOrderNumber: { increment: 1 }, testOrderPlaced: true },
        select: { nextOrderNumber: true },
      });
      const number = nextOrderNumber - 1;
      const now = new Date();

      const order = await tx.order.create({
        data: {
          tenantId: tenant.id, number, placedAt: now, customerName: name, customerPhone: phone, customerCity: cityMatch ?? cityInput,
          customerAddress: address, cityInput, cityMatch, deliveryFee,
          source: "website",
          weightGrams: rows.reduce((s, r) => s + r.line.qty * 700, 0),
          lines: {
            create: rows.map(({ product, line, art }) => ({
              tenantId: tenant.id, productId: product.id, name: product.name, variant: line.variant, sku: product.sku,
              qty: line.qty, unitPrice: product.price, art: toJson(art),
            })),
          },
          events: {
            create: [
              { tenantId: tenant.id, position: 0, title: "Order placed", at: now, status: "done" },
              { tenantId: tenant.id, position: 1, title: `Packed at ${tenant.name}`, status: "current" },
              { tenantId: tenant.id, position: 2, title: "Handed to courier", status: "upcoming" },
              { tenantId: tenant.id, position: 3, title: "Out for delivery", status: "upcoming" },
              { tenantId: tenant.id, position: 4, title: "Delivered · pay rider", status: "upcoming" },
            ],
          },
        },
      });
      for (const { product, line } of rows) {
        await changeStock(tx, { tenantId: tenant.id, productId: product.id, delta: -line.qty, reason: "sold", orderNumber: number });
        await tx.product.update({ where: { id: product.id }, data: { sold30d: { increment: line.qty } } });
      }
      await tx.cart.delete({ where: { id: cartId } });

      const confirmation = await createOrderConfirmationInTx(tx, {
        tenantId: tenant.id,
        orderId: order.id,
      });

      return {
        id: order.id,
        number,
        total: subtotal + deliveryFee,
        confirmationId: confirmation.ok ? confirmation.confirmation.id : null,
      };
    });
  } catch (e) {
    if (e instanceof CheckoutError) return { errors: { form: e.message } };
    throw e;
  }

  (await cookies()).delete(cartCookie(tenant.id));
  updateTag(tags.products(tenant.id));
  if (tenant.settings.notifyNewOrder) {
    await notifyOwners(tenant.id, tenant.name, created.number, created.total, name, cityMatch ?? cityInput);
  }
  if (created.confirmationId) {
    const confirmationId = created.confirmationId;
    const tenantId = tenant.id;
    after(() => {
      void enqueueOrderConfirmationSend({ tenantId, confirmationId }).catch((error) => {
        console.error(
          `[checkout] order-confirmation enqueue failed order=${created.id}:`,
          error instanceof Error ? error.message : error,
        );
      });
    });
  }
  redirect(`/orders/${created.id}`);
}

class CheckoutError extends Error {}

async function notifyOwners(tenantId: string, storeName: string, number: number, total: number, customer: string, city: string) {
  const owners = await prisma().membership.findMany({ where: { tenantId, role: "owner" }, include: { user: { select: { email: true } } } });
  const appUrl = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
  await Promise.all(
    owners.map((o) =>
      sendEmail({
        to: o.user.email,
        subject: `New COD order #${number} · ${formatMoney(total)}`,
        text: `${customer} in ${city} placed order #${number} for ${formatMoney(total)} (cash on delivery).\n${appUrl}/admin/orders/${number}`,
        html: emailLayout({
          heading: `New order #${number}`,
          body: `${customer} in ${city} ordered from ${storeName}. Collect ${formatMoney(total)} on delivery.`,
          cta: { label: "Open order", url: `${appUrl}/admin/orders/${number}` },
        }),
      }),
    ),
  );
}
