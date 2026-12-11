import { withTenant } from "@crackastore/db";
import type { BookResult } from "../types";

function trackingNo(orderNumber: number, at = new Date()) {
  return `CAS-${String(orderNumber).padStart(4, "0")}-${at.getTime().toString(36).toUpperCase()}`;
}

/** Book packed pending orders: assign a tracking number and mark them booked. */
export async function bookParcelsForStore(tenantId: string, numbers: number[]): Promise<BookResult> {
  const list = [...new Set(numbers.filter(Number.isInteger))].slice(0, 100);
  return withTenant(tenantId, async (tx) => {
    const orders = await tx.order.findMany({
      where: { number: { in: list }, status: "pending", packed: true },
      include: { lines: true },
    });
    const result: BookResult = { booked: [], failed: [] };
    for (const number of list) {
      const o = orders.find((x) => x.number === number);
      if (!o) {
        result.failed.push({ number, error: "Not ready to ship" });
        continue;
      }
      if (!o.cityMatch) {
        result.failed.push({ number, error: "City needs a fix" });
        continue;
      }
      const now = new Date();
      const tracking = trackingNo(o.number, now);
      await tx.order.update({
        where: { id: o.id },
        data: { status: "booked", trackingNo: tracking },
      });
      await tx.shipmentEvent.deleteMany({ where: { orderId: o.id, status: "upcoming" } });
      await tx.shipmentEvent.updateMany({
        where: { orderId: o.id, status: "current" },
        data: { status: "done", at: now },
      });
      const position = await tx.shipmentEvent.count({ where: { orderId: o.id } });
      await tx.shipmentEvent.createMany({
        data: [
          {
            tenantId,
            orderId: o.id,
            position,
            title: "Ready to ship",
            at: now,
            note: "label printed",
            status: "current",
          },
          {
            tenantId,
            orderId: o.id,
            position: position + 1,
            title: "Out for delivery",
            status: "upcoming",
          },
          {
            tenantId,
            orderId: o.id,
            position: position + 2,
            title: "Delivered",
            status: "upcoming",
          },
        ],
      });
      result.booked.push({ number, trackingNo: tracking });
    }
    return result;
  });
}
