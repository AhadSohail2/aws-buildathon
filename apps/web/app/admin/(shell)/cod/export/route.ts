import { withTenant } from "@crackastore/db";
import { getAdminContext } from "@/lib/data/tenant";

/**
 * CSV for the accountant (all batches) or, with ?batch=, the proof pack for
 * one batch: every short parcel with the order details a courier asks for.
 * Tenant from the signed-in membership; RLS scopes every query.
 */

const cell = (v: string | number | null | undefined) => {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};
const row = (values: Array<string | number | null | undefined>) => values.map(cell).join(",");
const rupees = (paisa: number) => (paisa / 100).toFixed(0);
const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "");

export async function GET(request: Request) {
  const { tenant } = await getAdminContext();
  const batch = new URL(request.url).searchParams.get("batch")?.slice(0, 80) ?? null;

  const csv = await withTenant(tenant.id, async (tx) => {
    if (batch) {
      const b = await tx.settlementBatch.findFirst({ where: { batch }, include: { disputes: { include: { parcels: true } } } });
      if (!b) return null;
      const parcels = b.disputes.flatMap((d) => d.parcels);
      const orders = await tx.order.findMany({
        where: { number: { in: parcels.map((p) => p.orderNumber) } },
        select: { number: true, customerName: true, customerPhone: true, customerCity: true, customerAddress: true, trackingNo: true, courier: true },
      });
      const byNumber = new Map(orders.map((o) => [o.number, o]));
      return [
        row([`Proof pack · ${tenant.name} · batch ${b.batch} · ${b.courier}`]),
        row(["Expected (Rs)", rupees(b.expected), "Remitted (Rs)", rupees(b.remitted), "Short (Rs)", rupees(parcels.reduce((s, p) => s + p.amount, 0))]),
        "",
        row(["Order", "Tracking no.", "Delivered on", "COD (Rs)", "Customer", "Phone", "City", "Address"]),
        ...parcels.map((p) => {
          const o = byNumber.get(p.orderNumber);
          return row([p.orderNumber, o?.trackingNo, day(p.deliveredAt), rupees(p.amount), o?.customerName, o?.customerPhone, o?.customerCity, o?.customerAddress]);
        }),
      ].join("\r\n");
    }

    const batches = await tx.settlementBatch.findMany({ orderBy: [{ weekOf: "desc" }, { batch: "desc" }], include: { disputes: { include: { parcels: true } } } });
    return [
      row(["Batch", "Courier", "Week of", "Parcels", "Expected (Rs)", "Collected (Rs)", "Remitted (Rs)", "Outstanding (Rs)", "Disputed (Rs)", "Status", "Paid on", "Reference", "Note"]),
      ...batches.map((b) => {
        const disputed = b.disputes.filter((d) => !d.resolvedAt).flatMap((d) => d.parcels).reduce((s, p) => s + p.amount, 0);
        return row([
          b.batch, b.courier, day(b.weekOf), b.parcels, rupees(b.expected), rupees(b.collected), rupees(b.remitted),
          rupees(b.expected - b.remitted), rupees(disputed), b.status, day(b.paidAt), b.reference, b.note,
        ]);
      }),
    ].join("\r\n");
  });

  if (csv === null) return new Response("Batch not found", { status: 404 });
  const name = batch ? `proof-pack-${batch}.csv` : `cod-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
  return new Response("﻿" + csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name.replace(/[^\w.-]/g, "_")}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
