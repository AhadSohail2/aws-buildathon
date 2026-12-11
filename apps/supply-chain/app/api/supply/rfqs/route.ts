import { handle, json, readJson, requireMerchant } from "@/lib/api/http";
import { presentApproval, presentRfq } from "@/lib/supply/present";
import { createRfqDraft, listRfqs } from "@/lib/supply/rfq";
import { RFQ_STATUSES } from "@/lib/supply/schemas";

/** GET ?status= */
export const GET = handle(async (req: Request) => {
  const ctx = await requireMerchant(req);
  const status = new URL(req.url).searchParams.get("status");
  const rfqs = await listRfqs(ctx, {
    status: RFQ_STATUSES.find((s) => s === status),
  });
  return json({ rfqs: rfqs.map(presentRfq) });
});

/**
 * POST { productId, variant?, quantity, neededBy, targetPrice, maxPrice, maxRounds?, supplierIds? }
 * Creates a draft and a send_rfq approval. Nothing is sent until the owner approves.
 */
export const POST = handle(async (req: Request) => {
  const ctx = await requireMerchant(req);
  const { rfq, approval } = await createRfqDraft(ctx, await readJson(req));
  return json({ rfq: presentRfq(rfq), approval: presentApproval(approval), note: "Waiting for the owner's approval; nothing has been sent." }, 201);
});
