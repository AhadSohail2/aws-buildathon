import { NextRequest, NextResponse } from "next/server";

const VERIFY_TOKEN = process.env.INSTAGRAM_WEBHOOK_VERIFY_TOKEN;

/**
 * GET /api/instagram/webhook
 * Meta calls this to verify the webhook endpoint during setup.
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);

  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  if (mode === "subscribe" && token === VERIFY_TOKEN) {
    console.log("[Instagram Webhook] Verified successfully.");
    return new NextResponse(challenge, { status: 200 });
  }

  console.warn("[Instagram Webhook] Verification failed. Token mismatch.");
  return new NextResponse("Forbidden", { status: 403 });
}

/**
 * POST /api/instagram/webhook
 * Meta sends Instagram events (new comments, messages, etc.) here.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    console.log("[Instagram Webhook] Event received:", JSON.stringify(body, null, 2));

    // Handle specific events here as needed
    // e.g. body.object === "instagram" && body.entry[0].changes[0].field

    return NextResponse.json({ received: true }, { status: 200 });
  } catch (err) {
    console.error("[Instagram Webhook] Error parsing event:", err);
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }
}
