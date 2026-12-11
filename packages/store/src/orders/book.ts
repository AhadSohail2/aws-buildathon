import { withTenant, type Tx } from "@crackastore/db";
import { decryptSecret } from "@crackastore/db/crypto";
import { COURIER_NAMES, createAdapter, CourierError, type CourierId } from "@crackastore/couriers";
import { AUTO_COURIER_BY_CITY } from "../courier-routing";
import type { BookResult } from "../types";

async function credsFor(tx: Tx, courier: CourierId) {
  const acc = await tx.courierAccount.findFirst({ where: { courier, connected: true } });
  if (!acc?.keyCiphertext) return null;
  return { apiKey: decryptSecret(acc.keyCiphertext), account: acc.secondValue ?? undefined };
}

/** Book packed pending orders with their (auto-picked) courier. */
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
      const courier = o.courier ?? AUTO_COURIER_BY_CITY[o.cityMatch];
      if (!courier) {
        result.failed.push({ number, error: "No courier covers this city" });
        continue;
      }
      const creds = await credsFor(tx, courier);
      if (!creds) {
        result.failed.push({ number, error: `${COURIER_NAMES[courier]} is not connected` });
        continue;
      }
      try {
        const cod = o.lines.reduce((s, l) => s + l.qty * l.unitPrice, 0) + o.deliveryFee;
        const { trackingNo } = await createAdapter(courier).book(
          {
            orderRef: String(o.number),
            codAmount: cod,
            weightGrams: o.weightGrams,
            pieces: o.lines.reduce((s, l) => s + l.qty, 0),
            customer: {
              name: o.customerName,
              phone: o.customerPhone,
              address: o.customerAddress,
              city: o.cityMatch,
            },
          },
          creds,
        );
        const now = new Date();
        await tx.order.update({
          where: { id: o.id },
          data: { courier, status: "booked", trackingNo },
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
              title: `Handed to ${COURIER_NAMES[courier]}`,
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
        result.booked.push({ number, courier, trackingNo });
      } catch (e) {
        result.failed.push({
          number,
          error: e instanceof CourierError ? e.message : "Courier did not respond",
        });
      }
    }
    return result;
  });
}
