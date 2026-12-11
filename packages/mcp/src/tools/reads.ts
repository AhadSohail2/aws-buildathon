import {
  checkStock,
  getCodSummary,
  getCustomer,
  getDashboard,
  getOrderByNumber,
  listDisputes,
  listLowStock,
  listOrders,
  type OrderStage,
} from "@crackastore/store";
import type { StoreAgentContext } from "../context";
import { auditedToolCall } from "../audit";
import { paisaToPkr, formatRs } from "../money";
import {
  formatCustomer,
  formatDashboard,
  formatDispute,
  formatOrderBrief,
  formatStock,
} from "./format";
import type {
  checkStockSchema,
  getCustomerSchema,
  getOrderSchema,
  getOrdersByPhoneSchema,
  listLowStockSchema,
  listOrdersSchema,
} from "./schemas";
import type { z } from "zod";

export async function runGetDashboard(ctx: StoreAgentContext) {
  return auditedToolCall(ctx, "get_dashboard", {}, async () => {
    const d = await getDashboard(ctx.storeId);
    return { ok: true, dashboard: formatDashboard(d) };
  });
}

export async function runListOrders(
  ctx: StoreAgentContext,
  args: z.infer<typeof listOrdersSchema>,
) {
  return auditedToolCall(ctx, "list_orders", args, async () => {
    const qParts: string[] = [];
    if (args.phone) qParts.push(args.phone);
    if (args.orderNumber) qParts.push(String(args.orderNumber));
    if (args.query) qParts.push(args.query);
    const q = qParts.length ? qParts.join(" ") : undefined;

    const orders = await listOrders(
      ctx.storeId,
      {
        status: args.status as OrderStage | undefined,
        q,
      },
      { take: args.limit, skip: 0 },
    );
    return {
      ok: true,
      count: orders.length,
      orders: orders.map(formatOrderBrief),
    };
  });
}

export async function runGetOrder(
  ctx: StoreAgentContext,
  args: z.infer<typeof getOrderSchema>,
) {
  return auditedToolCall(ctx, "get_order", args, async () => {
    const order = await getOrderByNumber(ctx.storeId, args.orderNumber);
    if (!order) return { ok: false, error: "Order not found" };
    return { ok: true, order: formatOrderBrief(order) };
  });
}

export async function runGetOrdersByPhone(
  ctx: StoreAgentContext,
  args: z.infer<typeof getOrdersByPhoneSchema>,
) {
  return auditedToolCall(ctx, "get_orders_by_phone", args, async () => {
    const orders = await listOrders(
      ctx.storeId,
      { q: args.phone },
      { take: args.limit, skip: 0 },
    );
    return {
      ok: true,
      phone: args.phone,
      count: orders.length,
      orders: orders.map(formatOrderBrief),
    };
  });
}

export async function runGetCodSummary(ctx: StoreAgentContext) {
  return auditedToolCall(ctx, "get_cod_summary", {}, async () => {
    const summary = await getCodSummary(ctx.storeId);
    if (!summary) return { ok: true, summary: null };
    return {
      ok: true,
      summary: {
        weekOf: summary.weekOf,
        currency: "PKR" as const,
        expected: paisaToPkr(summary.expected),
        remitted: paisaToPkr(summary.remitted),
        short: paisaToPkr(summary.short),
        heldByCouriers: paisaToPkr(summary.heldByCouriers),
        withCustomers: paisaToPkr(summary.withCustomers),
        parcels: summary.parcels,
        courierCount: summary.courierCount,
        expectedLabel: formatRs(summary.expected),
        shortLabel: formatRs(summary.short),
      },
    };
  });
}

export async function runListDisputes(ctx: StoreAgentContext) {
  return auditedToolCall(ctx, "list_disputes", {}, async () => {
    const disputes = await listDisputes(ctx.storeId);
    return { ok: true, disputes: disputes.map(formatDispute) };
  });
}

export async function runGetCustomer(
  ctx: StoreAgentContext,
  args: z.infer<typeof getCustomerSchema>,
) {
  return auditedToolCall(ctx, "get_customer", args, async () => {
    const customer = await getCustomer(ctx.storeId, args.phone);
    if (!customer) return { ok: false, error: "Customer not found" };
    return { ok: true, customer: formatCustomer(customer) };
  });
}

export async function runCheckStock(
  ctx: StoreAgentContext,
  args: z.infer<typeof checkStockSchema>,
) {
  return auditedToolCall(ctx, "check_stock", args, async () => {
    const products = await checkStock(ctx.storeId, args.query, 5);
    return { ok: true, products: products.map(formatStock) };
  });
}

export async function runListLowStock(
  ctx: StoreAgentContext,
  args: z.infer<typeof listLowStockSchema>,
) {
  return auditedToolCall(ctx, "list_low_stock", args, async () => {
    const products = await listLowStock(ctx.storeId, args.limit);
    return { ok: true, products: products.map(formatStock) };
  });
}
