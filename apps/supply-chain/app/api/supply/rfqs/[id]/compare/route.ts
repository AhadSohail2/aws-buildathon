import { handle, json, requireMerchant } from "@/lib/api/http";
import { presentComparison, presentRfq } from "@/lib/supply/present";
import { compareQuotes } from "@/lib/supply/rfq";

export const GET = handle(async (req: Request, { params }: RouteContext<"/api/supply/rfqs/[id]/compare">) => {
  const ctx = await requireMerchant(req);
  const { id } = await params;
  const { rfq, comparison } = await compareQuotes(ctx, id);
  return json({ rfq: presentRfq(rfq), comparison: presentComparison(comparison) });
});
