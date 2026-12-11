import type { Prisma, Tx } from "@crackastore/db";
import { fromJson } from "../json";
import { iso } from "../time";
import type {
  Order,
  OrderConfirmationSummary,
  OrderLabel,
  ProductArt,
} from "../types";

const confirmationInclude = {
  select: {
    id: true,
    status: true,
    needsAttention: true,
    escalationReason: true,
    lastCustomerLanguage: true,
    remindAt: true,
    noReplyAt: true,
    firstMessageSentAt: true,
    reminderSentAt: true,
  },
} as const;

export function findOrders(tx: Tx, where: Prisma.OrderWhereInput = {}, page?: { take: number; skip: number }) {
  return tx.order.findMany({
    where,
    orderBy: { number: "desc" },
    ...(page ? { take: Math.min(Math.max(page.take, 1), 500), skip: Math.max(page.skip, 0) } : {}),
    include: {
      lines: true,
      events: { orderBy: { position: "asc" } },
      labels: { include: { label: { select: { id: true, name: true, color: true } } } },
      confirmation: confirmationInclude,
    },
  });
}

export type DbOrder = Awaited<ReturnType<typeof findOrders>>[number];

/** Orders loaded without the confirmation join (e.g. nested under confirmation). */
export type OrderRowInput = Omit<DbOrder, "confirmation"> & {
  confirmation?: DbOrder["confirmation"] | null;
};

function toConfirmationSummary(
  c: NonNullable<DbOrder["confirmation"]>,
): OrderConfirmationSummary {
  return {
    id: c.id,
    status: c.status,
    needsAttention: c.needsAttention,
    escalationReason: c.escalationReason ?? undefined,
    lastCustomerLanguage: c.lastCustomerLanguage,
    remindAt: iso(c.remindAt),
    noReplyAt: iso(c.noReplyAt),
    firstMessageSentAt: iso(c.firstMessageSentAt),
    reminderSentAt: iso(c.reminderSentAt),
  };
}

export function toOrder(o: OrderRowInput): Order {
  return {
    id: o.id,
    tenantId: o.tenantId,
    number: o.number,
    placedAt: o.placedAt.toISOString(),
    customer: {
      name: o.customerName,
      phone: o.customerPhone,
      city: o.customerCity,
      address: o.customerAddress,
      history: { delivered: 0, returned: 0, refused: 0 },
    },
    lines: o.lines.map((l) => ({
      productId: l.productId ?? "",
      name: l.name,
      variant: l.variant,
      sku: l.sku,
      qty: l.qty,
      unitPrice: l.unitPrice,
      art: fromJson<ProductArt>(l.art),
    })),
    deliveryFee: o.deliveryFee,
    courier: o.courier,
    status: o.status,
    trackingNo: o.trackingNo ?? undefined,
    weightKg: o.weightGrams / 1000,
    cityInput: o.cityInput,
    cityMatch: o.cityMatch,
    packed: o.packed,
    confirmationStatus: o.confirmationStatus,
    confirmation: o.confirmation ? toConfirmationSummary(o.confirmation) : undefined,
    rider: o.riderName ? { name: o.riderName, phoneMasked: o.riderPhoneMasked ?? "" } : undefined,
    events: o.events.map((e) => ({
      id: e.id,
      title: e.title,
      at: iso(e.at),
      note: e.note ?? undefined,
      status: e.status,
      expected: iso(e.expected),
    })),
    eta: iso(o.eta),
    labels: o.labels
      .map((l) => l.label as OrderLabel)
      .sort((a, b) => a.name.localeCompare(b.name)),
    internalNote: o.internalNote ?? undefined,
  };
}

export const orderTotal = (o: {
  lines: Array<{ qty: number; unitPrice: number }>;
  deliveryFee: number;
}) => o.lines.reduce((s, l) => s + l.qty * l.unitPrice, 0) + o.deliveryFee;
