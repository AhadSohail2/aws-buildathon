import type { Metadata } from "next";
import { adminRepository } from "@/lib/data/tenant";
import { formatClock, orderTotal } from "@/lib/format";
import type { Order } from "@/lib/data/types";
import { DispatchStation, type ReadyRow } from "./dispatch-station";

export const metadata: Metadata = { title: "Dispatch" };

const toRow = (o: Order): ReadyRow => ({
  id: o.id,
  number: o.number,
  customer: o.customer.name,
  phone: o.customer.phone,
  cityInput: o.cityInput,
  city: o.cityMatch,
  courier: o.courier,
  weightKg: o.weightKg,
  cod: orderTotal(o),
  trackingNo: o.trackingNo,
});

export default async function DispatchPage() {
  const repo = await adminRepository();
  const [ready, shipping, handover, scans, cities, courierRules] = await Promise.all([
    repo.listReadyToShip(),
    // Booked and waiting for the courier to pick up (newest 200).
    repo.listOrders({ view: "shipping" }, { take: 200, skip: 0 }),
    repo.getHandover(),
    repo.listRecentScans(),
    repo.listCourierCities(),
    repo.getCourierRules(),
  ]);
  const awaitingPickup = shipping.filter((o) => o.status === "booked");

  return (
    <DispatchStation
      clock={formatClock(repo.now(), false)}
      rows={ready.map(toRow)}
      bookedRows={awaitingPickup.map(toRow)}
      handover={handover}
      scans={scans.map((s) => ({ ...s, time: formatClock(s.at) }))}
      cities={cities}
      courierRules={courierRules}
    />
  );
}
