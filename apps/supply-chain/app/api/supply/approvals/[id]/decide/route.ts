import { handle, hasInternalSecret, json, readJson, sessionCtx } from "@/lib/api/http";
import { decideApproval } from "@/lib/supply/approvals";
import { SupplyError, type SupplyCtx } from "@/lib/supply/context";
import { presentApproval } from "@/lib/supply/present";
import { approvalDecisionInput } from "@/lib/supply/schemas";

/**
 * POST { decision: "approve" | "reject" } — owner only.
 * Callers: the dashboard (signed-in owner), or the WhatsApp gateway when the
 * owner taps Approve/Reject (x-gateway-secret, with merchantId). API keys and
 * MCP tools are refused.
 */
export const POST = handle(async (req: Request, { params }: RouteContext<"/api/supply/approvals/[id]/decide">) => {
  const { id } = await params;
  const body = approvalDecisionInput.parse(await readJson(req));
  let ctx: SupplyCtx | null;
  if (hasInternalSecret(req)) {
    if (!body.merchantId) throw new SupplyError("merchantId is required");
    ctx = { merchantId: body.merchantId, source: "gateway", actor: "owner", actorName: body.decidedBy ?? "WhatsApp" };
  } else if (req.headers.get("authorization")) {
    return json({ error: "Only the store owner can approve or reject" }, 403);
  } else {
    ctx = await sessionCtx();
    if (!ctx) return json({ error: "Sign in as the store owner" }, 401);
  }
  const { approval, messages } = await decideApproval(ctx, id, body.decision);
  return json({ approval: presentApproval(approval), messages });
});
