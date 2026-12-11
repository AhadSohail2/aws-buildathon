import { NextResponse } from "next/server";
import { jsonError, requireUserStore } from "@/lib/api";
import { listRecentMessages } from "@/lib/whatsapp/message-service";

export async function GET(request: Request) {
  const auth = await requireUserStore();
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const limit = Number(searchParams.get("limit") ?? "50");
    const sessionId = searchParams.get("sessionId") ?? undefined;

    const messages = await listRecentMessages(auth.data.store.id, {
      limit: Number.isFinite(limit) ? limit : 50,
      sessionId,
    });

    return NextResponse.json({ messages });
  } catch (error) {
    return jsonError(error, 500);
  }
}
