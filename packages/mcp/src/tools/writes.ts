import {
  AGENT_STATUS_TARGETS,
  canMove,
  checkStock,
  getOrderByNumber,
  listOrders,
  orderTotal,
  stageOf,
  type AgentStatusTarget,
} from "@crackastore/store";
import type { StoreAgentContext } from "../context";
import { auditedToolCall } from "../audit";
import { upsertPendingAction, type PendingToolName } from "../confirm";
import { formatRs } from "../money";
import type {
  addProductSchema,
  archiveProductSchema,
  bookParcelsSchema,
  cancelOrderSchema,
  confirmAndPackSchema,
  createOrderSchema,
  sendWhatsappSchema,
  updateOrderDetailsSchema,
  updateOrderStatusSchema,
  updateProductSchema,
  updateStockSchema,
} from "./schemas";
import type { z } from "zod";

function actorLabel(ctx: StoreAgentContext): string {
  return `whatsapp:${ctx.actorPhone}`;
}

async function proposeWrite(
  ctx: StoreAgentContext,
  toolName: PendingToolName,
  args: Record<string, unknown>,
  summary: string,
  extra?: Record<string, unknown>,
) {
  await upsertPendingAction(ctx, { toolName, arguments: args, summary });
  return {
    status: "confirmation_required" as const,
    summary,
    ...extra,
  };
}

export async function runConfirmAndPack(
  ctx: StoreAgentContext,
  args: z.infer<typeof confirmAndPackSchema>,
) {
  return auditedToolCall(ctx, "confirm_and_pack", args, async () => {
    const order = await getOrderByNumber(ctx.storeId, args.orderNumber);
    if (!order) {
      return { ok: false, error: "Order not found" };
    }
    if (order.status !== "pending") {
      return {
        ok: false,
        error: `Order #${order.number} is ${stageOf(order)}, not waiting for confirmation`,
      };
    }
    if (order.packed) {
      return {
        ok: false,
        error: `Order #${order.number} is already packed`,
      };
    }

    const summary = [
      `Pack order #${order.number}`,
      `Customer: ${order.customer.name} · ${order.cityMatch ?? order.customer.city}`,
      `Amount: ${formatRs(orderTotal(order))} COD`,
      `Reply YES to confirm.`,
    ].join("\n");

    return proposeWrite(ctx, "confirm_and_pack", { orderNumber: args.orderNumber }, summary);
  });
}

export async function runBookParcels(
  ctx: StoreAgentContext,
  args: z.infer<typeof bookParcelsSchema>,
) {
  return auditedToolCall(ctx, "book_parcels", args, async () => {
    const ready = await listOrders(
      ctx.storeId,
      { status: "packed" },
      { take: 100, skip: 0 },
    );
    const readySet = new Set(ready.map((o) => o.number));
    const eligible = args.orderNumbers.filter((n) => readySet.has(n));
    const notReady = args.orderNumbers.filter((n) => !readySet.has(n));

    if (!eligible.length) {
      return {
        ok: false,
        error: notReady.length
          ? `None of those orders are packed and ready to book (${notReady.map((n) => `#${n}`).join(", ")})`
          : "No order numbers provided",
      };
    }

    const labels = eligible.map((n) => {
      const o = ready.find((x) => x.number === n)!;
      return `#${n} ${o.customer.name} ${formatRs(orderTotal(o))}`;
    });
    const summary = [
      `Book ${eligible.length} parcel(s):`,
      ...labels.map((l) => `• ${l}`),
      notReady.length ? `Skipping (not ready): ${notReady.map((n) => `#${n}`).join(", ")}` : null,
      `Reply YES to confirm.`,
    ]
      .filter(Boolean)
      .join("\n");

    return proposeWrite(
      ctx,
      "book_parcels",
      { orderNumbers: eligible },
      summary,
      { eligible, notReady },
    );
  });
}

export async function runSendWhatsapp(
  ctx: StoreAgentContext,
  args: z.infer<typeof sendWhatsappSchema>,
) {
  return auditedToolCall(ctx, "send_whatsapp", args, async () => {
    const preview = `${args.text.slice(0, 80)}${args.text.length > 80 ? "…" : ""}`;
    const summary = [
      `Send WhatsApp to ${args.to}:`,
      `"${preview}"`,
      `Reply YES to confirm.`,
    ].join("\n");

    return proposeWrite(ctx, "send_whatsapp", { to: args.to, text: args.text }, summary);
  });
}

export async function runUpdateProduct(
  ctx: StoreAgentContext,
  args: z.infer<typeof updateProductSchema>,
) {
  return auditedToolCall(ctx, "update_product", args, async () => {
    const patch: Record<string, unknown> = {};
    if (args.name !== undefined) patch.name = args.name;
    if (args.price !== undefined) patch.pricePaisa = Math.round(args.price * 100);
    if (args.description !== undefined) patch.description = args.description;
    if (args.lowStockAt !== undefined) patch.lowStockAt = args.lowStockAt;
    if (args.status !== undefined) patch.status = args.status;
    if (!Object.keys(patch).length) {
      return { status: "missing_fields" as const, missing: ["name|price|description|lowStockAt|status"] };
    }

    const bits = Object.entries(patch)
      .map(([k, v]) => `${k}=${k === "pricePaisa" ? formatRs(Number(v)) : String(v)}`)
      .join(", ");
    const summary = [
      `Update product ${args.sku.toUpperCase()}: ${bits}`,
      `Reply YES to confirm.`,
    ].join("\n");

    return proposeWrite(
      ctx,
      "update_product",
      { sku: args.sku.trim().toUpperCase(), ...patch },
      summary,
    );
  });
}

export async function runArchiveProduct(
  ctx: StoreAgentContext,
  args: z.infer<typeof archiveProductSchema>,
) {
  return auditedToolCall(ctx, "archive_product", args, async () => {
    const sku = args.sku.trim().toUpperCase();
    const matches = await checkStock(ctx.storeId, sku, 5);
    const product = matches.find((p) => p.sku.toUpperCase() === sku);
    if (!product) return { ok: false, error: "Product not found" };
    if (product.status === "draft") {
      return {
        ok: true,
        alreadyHidden: true,
        sku: product.sku,
        message: "Already hidden from your store (draft).",
      };
    }

    const summary = [
      `Hide product ${product.sku} from the store (moves to draft). Stock is kept.`,
      `Reply YES to confirm.`,
    ].join("\n");
    return proposeWrite(ctx, "archive_product", { sku: product.sku }, summary);
  });
}

export async function runUpdateStock(
  ctx: StoreAgentContext,
  args: z.infer<typeof updateStockSchema>,
) {
  return auditedToolCall(ctx, "update_stock", args, async () => {
    if (args.mode !== "set" && args.qty === 0) {
      return { ok: false, error: "Enter how many." };
    }
    const summary = [
      `Stock ${args.mode} ${args.qty} for ${args.sku.toUpperCase()} (reason: ${args.reason}).`,
      `Reply YES to confirm.`,
    ].join("\n");

    return proposeWrite(
      ctx,
      "update_stock",
      {
        sku: args.sku.trim().toUpperCase(),
        mode: args.mode,
        qty: args.qty,
        reason: args.reason,
        note: args.note ?? null,
        actor: actorLabel(ctx),
      },
      summary,
    );
  });
}

export async function runCreateOrder(
  ctx: StoreAgentContext,
  args: z.infer<typeof createOrderSchema>,
) {
  return auditedToolCall(ctx, "create_order", args, async () => {
    const missing: string[] = [];
    if (!args.name?.trim()) missing.push("name");
    if (!args.city?.trim()) missing.push("city");
    if (!args.address?.trim()) missing.push("address");
    if (missing.length) {
      return { status: "missing_fields" as const, missing };
    }

    const source = args.source ?? "whatsapp";
    const itemsLabel = args.items
      .map((i) => `${i.qty}× ${i.product}${i.variant ? ` (${i.variant})` : ""}`)
      .join(", ");
    const summary = [
      `Create ${source} COD order`,
      `Customer: ${args.name} · ${args.phone}`,
      `City: ${args.city}`,
      `Address: ${args.address}`,
      `Items: ${itemsLabel}`,
      args.notes ? `Note: ${args.notes}` : null,
      `Reply YES to confirm.`,
    ]
      .filter(Boolean)
      .join("\n");

    return proposeWrite(
      ctx,
      "create_order",
      {
        phone: args.phone,
        name: args.name!.trim(),
        city: args.city!.trim(),
        address: args.address!.trim(),
        notes: args.notes ?? null,
        source,
        items: args.items,
      },
      summary,
    );
  });
}

export async function runUpdateOrderStatus(
  ctx: StoreAgentContext,
  args: z.infer<typeof updateOrderStatusSchema>,
) {
  return auditedToolCall(ctx, "update_order_status", args, async () => {
    const order = await getOrderByNumber(ctx.storeId, args.orderNumber);
    if (!order) return { ok: false, error: "Order not found" };
    const from = stageOf(order);
    const to = String(args.to);
    if (!(AGENT_STATUS_TARGETS as readonly string[]).includes(to)) {
      return {
        ok: false,
        error:
          to === "cancelled"
            ? "Use cancel_order with a reason to cancel. update_order_status only supports packed, booked, or to_confirm."
            : "Courier stages stay on the website. update_order_status only supports packed, booked, or to_confirm.",
      };
    }
    const target = to as AgentStatusTarget;
    if (!canMove(from, target)) {
      return {
        ok: false,
        error: `Can’t go from “${from}” to “${target}”. Use cancel_order to cancel, or the website for courier stages.`,
      };
    }

    const labels: Record<AgentStatusTarget, string> = {
      packed: "mark packed (ready to ship)",
      booked: "book with the courier",
      to_confirm: "move back to “To confirm”",
    };
    const summary = [
      `Order #${order.number}: ${labels[target]}`,
      `Current stage: ${from}`,
      `Reply YES to confirm.`,
    ].join("\n");

    return proposeWrite(
      ctx,
      "update_order_status",
      { orderNumber: args.orderNumber, to: target },
      summary,
    );
  });
}

export async function runUpdateOrderDetails(
  ctx: StoreAgentContext,
  args: z.infer<typeof updateOrderDetailsSchema>,
) {
  return auditedToolCall(ctx, "update_order_details", args, async () => {
    const patch: Record<string, string> = {};
    if (args.name !== undefined) patch.name = args.name;
    if (args.phone !== undefined) patch.phone = args.phone;
    if (args.address !== undefined) patch.address = args.address;
    if (args.city !== undefined) patch.city = args.city;
    if (args.notes !== undefined) patch.notes = args.notes;
    if (!Object.keys(patch).length) {
      return { status: "missing_fields" as const, missing: ["name|phone|address|city|notes"] };
    }

    const order = await getOrderByNumber(ctx.storeId, args.orderNumber);
    if (!order) return { ok: false, error: "Order not found" };
    if (order.status !== "pending") {
      return {
        ok: false,
        error: "Customer details can only be changed before the parcel is booked.",
      };
    }

    const bits = Object.entries(patch).map(([k, v]) => `${k} → ${v}`).join(", ");
    const summary = [
      `Update order #${args.orderNumber}: ${bits}`,
      `Reply YES to confirm.`,
    ].join("\n");

    return proposeWrite(
      ctx,
      "update_order_details",
      { orderNumber: args.orderNumber, ...patch },
      summary,
    );
  });
}

export async function runCancelOrder(
  ctx: StoreAgentContext,
  args: z.infer<typeof cancelOrderSchema>,
) {
  return auditedToolCall(ctx, "cancel_order", args, async () => {
    const reason = args.reason?.trim();
    if (!reason) {
      return { status: "missing_fields" as const, missing: ["reason"] };
    }

    const order = await getOrderByNumber(ctx.storeId, args.orderNumber);
    if (!order) return { ok: false, error: "Order not found" };
    if (order.status !== "pending" && order.status !== "booked") {
      return {
        ok: false,
        error: "The courier has the parcel. Ask them to return it, then mark it returned on the website.",
      };
    }

    const bookedNote =
      order.status === "booked"
        ? " Any courier booking will be cancelled."
        : "";
    const summary = [
      `Cancel order #${order.number}`,
      `Customer: ${order.customer.name} · ${formatRs(orderTotal(order))} COD`,
      `Reason: ${reason}`,
      `Stock will be restored.${bookedNote}`,
      `Reply YES to cancel (NO keeps the order).`,
    ].join("\n");

    return proposeWrite(
      ctx,
      "cancel_order",
      { orderNumber: args.orderNumber, reason },
      summary,
    );
  });
}

export async function runAddProduct(
  ctx: StoreAgentContext,
  args: z.infer<typeof addProductSchema>,
) {
  return auditedToolCall(ctx, "add_product", args, async () => {
    const name = args.name.trim();
    const description = args.description?.trim();
    const priceLabel = formatRs(Math.round(args.price * 100));
    const summary = [
      `Add product "${name}"`,
      `Price: ${priceLabel}`,
      `Stock: ${args.stock}`,
      description ? `Description: ${description}` : null,
      `A SKU will be assigned automatically.`,
      `Reply YES to confirm.`,
    ]
      .filter(Boolean)
      .join("\n");

    await upsertPendingAction(ctx, {
      toolName: "add_product",
      arguments: {
        name,
        price: args.price,
        stock: args.stock,
        ...(description ? { description } : {}),
      },
      summary,
    });

    return {
      status: "confirmation_required" as const,
      summary,
    };
  });
}
