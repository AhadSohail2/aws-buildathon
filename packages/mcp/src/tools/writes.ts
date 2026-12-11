import { getOrderByNumber, listOrders, orderTotal, stageOf } from "@crackastore/store";
import type { StoreAgentContext } from "../context";
import { auditedToolCall } from "../audit";
import { upsertPendingAction } from "../confirm";
import { formatRs } from "../money";
import type { addProductSchema, bookParcelsSchema, confirmAndPackSchema, sendWhatsappSchema } from "./schemas";
import type { z } from "zod";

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

    const summary =
      `Pack order #${order.number} for ${order.customer.name}, ${formatRs(orderTotal(order))} COD` +
      ` in ${order.cityMatch ?? order.customer.city}. Reply YES to confirm.`;

    await upsertPendingAction(ctx, {
      toolName: "confirm_and_pack",
      arguments: { orderNumber: args.orderNumber },
      summary,
    });

    return {
      status: "confirmation_required" as const,
      summary,
    };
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
    const summary =
      `Book courier for ${eligible.length} parcel(s): ${labels.join("; ")}.` +
      (notReady.length ? ` Skipping not-ready: ${notReady.map((n) => `#${n}`).join(", ")}.` : "") +
      ` Reply YES to confirm.`;

    await upsertPendingAction(ctx, {
      toolName: "book_parcels",
      arguments: { orderNumbers: eligible },
      summary,
    });

    return {
      status: "confirmation_required" as const,
      summary,
      eligible,
      notReady,
    };
  });
}

export async function runSendWhatsapp(
  ctx: StoreAgentContext,
  args: z.infer<typeof sendWhatsappSchema>,
) {
  return auditedToolCall(ctx, "send_whatsapp", args, async () => {
    const summary =
      `Send WhatsApp to ${args.to}: "${args.text.slice(0, 80)}${args.text.length > 80 ? "…" : ""}".` +
      ` Reply YES to confirm.`;

    await upsertPendingAction(ctx, {
      toolName: "send_whatsapp",
      arguments: { to: args.to, text: args.text },
      summary,
    });

    return {
      status: "confirmation_required" as const,
      summary,
    };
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
    const summary =
      `Add "${name}" at ${priceLabel}, stock ${args.stock}.` +
      (description ? ` ${description}` : "") +
      ` A SKU will be assigned automatically. Reply YES to confirm.`;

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
