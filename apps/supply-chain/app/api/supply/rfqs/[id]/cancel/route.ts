import { handle, json, readJson, requireMerchant } from "@/lib/api/http";
import { presentRfq } from "@/lib/supply/present";
import { cancelRfq } from "@/lib/supply/rfq";

/** POST { reason } */
export const POST = handle(async (req: Request, { params }: RouteContext<"/api/supply/rfqs/[id]/cancel">) => {
  const ctx = await requireMerchant(req);
  const { id } = await params;
  return json({ rfq: presentRfq(await cancelRfq(ctx, id, await readJson(req))) });
});
