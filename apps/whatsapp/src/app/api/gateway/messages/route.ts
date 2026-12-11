import { NextResponse } from "next/server";
import {
  GatewayInputError,
  hasGatewaySecret,
  parseGatewayMessage,
  sendGatewayMessage,
} from "@/lib/gateway/gateway";
import { whatsappLog } from "@/lib/whatsapp/logger";

export const runtime = "nodejs";

/**
 * Send a WhatsApp message for another app (x-gateway-secret).
 * { merchantId, to, text, buttons?, context: { app, flow, refId }, requiresApproval? }
 * Replies on that chat are forwarded to the app's inbound endpoint.
 */
export async function POST(request: Request) {
  if (!hasGatewaySecret(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  try {
    const msg = parseGatewayMessage(body);
    const result = await sendGatewayMessage(msg);
    whatsappLog.info("gateway.sent", { app: msg.context.app, flow: msg.context.flow });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof GatewayInputError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    const message = error instanceof Error ? error.message : "Send failed";
    whatsappLog.error("gateway.send_failed", { error: message });
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
