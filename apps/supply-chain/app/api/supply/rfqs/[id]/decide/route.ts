import { handle, json, readJson, requireMerchant } from "@/lib/api/http";
import { presentApproval, presentOrder } from "@/lib/supply/present";
import { requestOrderApproval } from "@/lib/supply/purchaseOrders";
import { decideRfqInput } from "@/lib/supply/schemas";

/** POST { quoteId } — creates a PO and a place_order approval. Nothing goes to the supplier yet. */
export const POST = handle(async (req: Request, { params }: RouteContext<"/api/supply/rfqs/[id]/decide">) => {
  const ctx = await requireMerchant(req);
  const { id } = await params;
  const { quoteId } = decideRfqInput.parse(await readJson(req));
  const { order, approval } = await requestOrderApproval(ctx, id, quoteId);
  return json(
    { order: presentOrder(order), approval: presentApproval(approval), note: "Waiting for the owner's approval; nothing has been sent." },
    201,
  );
});
