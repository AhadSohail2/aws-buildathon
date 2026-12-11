import { handle, json, requireMerchant } from "@/lib/api/http";
import { listApprovals } from "@/lib/supply/approvals";
import { presentApproval } from "@/lib/supply/present";

/** GET ?status=pending|approved|rejected */
export const GET = handle(async (req: Request) => {
  const ctx = await requireMerchant(req);
  const s = new URL(req.url).searchParams.get("status");
  const status = s === "pending" || s === "approved" || s === "rejected" ? s : undefined;
  return json({ approvals: (await listApprovals(ctx, { status })).map(presentApproval) });
});
