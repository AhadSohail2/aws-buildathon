import { NextResponse } from "next/server";
import { WEBHOOK_SECRET_HEADER } from "@crackastore/gateway";
import {
  handleEvolutionWebhook,
  type EvolutionWebhookPayload,
} from "@/lib/whatsapp/webhook-handler";
import { whatsappLog } from "@/lib/whatsapp/logger";

export const runtime = "nodejs";
// Room for the queued reply that runs after the response (lib/jobs/run.ts).
export const maxDuration = 60;

function timingSafeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i += 1) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

function readWebhookSecret(request: Request): string | null {
  return (
    request.headers.get(WEBHOOK_SECRET_HEADER) ??
    request.headers.get("x-webhook-secret") ??
    null
  );
}

export async function POST(request: Request) {
  const expected = process.env.EVOLUTION_WEBHOOK_SECRET;
  if (!expected) {
    whatsappLog.error("webhook.config_missing", {
      detail: "EVOLUTION_WEBHOOK_SECRET is not set",
    });
    return NextResponse.json(
      { error: "Webhook not configured" },
      { status: 500 },
    );
  }

  const provided = readWebhookSecret(request);
  if (!provided || !timingSafeEqual(provided, expected)) {
    whatsappLog.warn("webhook.unauthorized", {
      hasHeader: Boolean(provided),
    });
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let payload: EvolutionWebhookPayload;
  try {
    payload = (await request.json()) as EvolutionWebhookPayload;
  } catch {
    whatsappLog.warn("webhook.invalid_json");
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  try {
    const result = await handleEvolutionWebhook(payload);
    // Always 200 when auth succeeded so Evolution does not retry forever
    // for unknown instances / ignored events.
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    whatsappLog.error("webhook.handler_failed", {
      error: error instanceof Error ? error.message : String(error),
      event: payload.event,
      instance: payload.instance,
    });
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : "Webhook handler failed",
      },
      { status: 500 },
    );
  }
}

/** Health / misconfigured method probe */
export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "evolution-webhook",
  });
}
