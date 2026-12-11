import { after } from "next/server";
import { handle, hasInternalSecret, json, readJson } from "@/lib/api/http";
import { processInbound, receiveInbound } from "@/lib/supply/inbound";

/**
 * From the WhatsApp gateway: { merchantId, from, text, messageId, context, receivedAt }.
 * Answers 200 at once; the reply is processed after the response. A repeated
 * messageId is acknowledged and ignored.
 */
export const POST = handle(async (req: Request) => {
  if (!hasInternalSecret(req)) return json({ error: "Invalid gateway secret" }, 401);
  const r = await receiveInbound(await readJson(req));
  if (r.duplicate || !r.id) return json({ ok: true, duplicate: true });
  const id = r.id;
  after(async () => {
    try {
      await processInbound(r.merchantId, id);
    } catch (e) {
      console.error("supply inbound processing failed", id, e);
    }
  });
  return json({ ok: true, id });
});
