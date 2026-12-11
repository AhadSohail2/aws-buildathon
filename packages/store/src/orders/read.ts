import { withTenant, type ParcelStatus, type Tx } from "@crackastore/db";
import { AUTO_COURIER_BY_CITY } from "../courier-routing";
import type { Order, OrderFilter } from "../types";
import { orderWhere } from "./filter";
import { findOrders, toOrder } from "./mappers";

export async function listOrdersTx(
  tx: Tx,
  filter: OrderFilter = {},
  page?: { take: number; skip: number },
): Promise<Order[]> {
  return (await findOrders(tx, orderWhere(filter), page)).map(toOrder);
}

export async function listOrders(
  tenantId: string,
  filter: OrderFilter = {},
  page?: { take: number; skip: number },
): Promise<Order[]> {
  return withTenant(tenantId, (tx) => listOrdersTx(tx, filter, page));
}

export async function getOrderByNumberTx(tx: Tx, number: number): Promise<Order | null> {
  const [o] = await findOrders(tx, { number });
  if (!o) return null;
  const order = toOrder(o);
  const past = await tx.order.groupBy({
    by: ["status"],
    where: { customerPhone: o.customerPhone, NOT: { id: o.id } },
    _count: true,
  });
  const count = (s: ParcelStatus) => past.find((p) => p.status === s)?._count ?? 0;
  order.customer.history = {
    delivered: count("delivered"),
    returned: count("returned"),
    refused: count("attempt_failed"),
  };

  if (order.confirmation) {
    const events = await tx.orderConfirmationEvent.findMany({
      where: { confirmationId: order.confirmation.id },
      orderBy: { createdAt: "asc" },
    });
    order.confirmation = {
      ...order.confirmation,
      events: events.map((e) => ({
        id: e.id,
        type: e.type,
        intent: e.intent ?? undefined,
        note: e.note ?? undefined,
        createdAt: e.createdAt.toISOString(),
      })),
    };
  }

  return order;
}

export async function getOrderByNumber(tenantId: string, number: number): Promise<Order | null> {
  return withTenant(tenantId, (tx) => getOrderByNumberTx(tx, number));
}

export async function listReadyToShipTx(tx: Tx): Promise<Order[]> {
  const rows = await findOrders(tx, { packed: true, status: "pending" });
  return rows.map(toOrder).map((o) => ({
    ...o,
    courier: o.courier ?? (o.cityMatch ? (AUTO_COURIER_BY_CITY[o.cityMatch] ?? null) : null),
  }));
}

export async function listReadyToShip(tenantId: string): Promise<Order[]> {
  return withTenant(tenantId, (tx) => listReadyToShipTx(tx));
}
