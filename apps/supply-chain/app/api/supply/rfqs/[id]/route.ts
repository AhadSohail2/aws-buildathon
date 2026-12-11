import { handle, json, requireMerchant } from "@/lib/api/http";
import { presentApproval, presentComparison, presentEvent, presentOrder, presentQuote, presentRfq } from "@/lib/supply/present";
import { getRfq } from "@/lib/supply/rfq";

/** Full RFQ: quotes so far, who hasn't replied, time left, comparison, timeline. */
export const GET = handle(async (req: Request, { params }: RouteContext<"/api/supply/rfqs/[id]">) => {
  const ctx = await requireMerchant(req);
  const { id } = await params;
  const d = await getRfq(ctx, id);
  return json({
    rfq: presentRfq(d.rfq),
    suppliers: d.rfq.suppliers.map((s) => ({
      id: s.supplierId,
      name: s.supplier.name,
      status: s.status,
      rounds: s.round,
      flagReason: s.flagReason,
    })),
    quotes: d.rfq.quotes.map(presentQuote),
    notReplied: d.notReplied,
    timeLeftSeconds: d.timeLeftMs == null ? null : Math.round(d.timeLeftMs / 1000),
    comparison: presentComparison(d.comparison),
    orders: d.rfq.orders.map(presentOrder),
    approvals: d.approvals.map(presentApproval),
    timeline: d.events.map(presentEvent),
  });
});
