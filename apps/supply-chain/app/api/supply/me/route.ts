import { handle, json, requireMerchant } from "@/lib/api/http";

/** Which merchant this API key (or session) belongs to. */
export const GET = handle(async (req: Request) => {
  const ctx = await requireMerchant(req);
  return json({ merchantId: ctx.merchantId, via: ctx.source === "api" ? "api_key" : "session" });
});
