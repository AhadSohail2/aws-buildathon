import { NextResponse } from "next/server";
import { jsonError, requireTenant } from "@/lib/api";
import { listSessions } from "@/lib/whatsapp/message-service";

export async function GET(request: Request) {
  const auth = await requireTenant();
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const limit = Number(searchParams.get("limit") ?? "50");
    const sessions = await listSessions(
      auth.data.tenant.id,
      Number.isFinite(limit) ? limit : 50,
    );
    return NextResponse.json({ sessions });
  } catch (error) {
    return jsonError(error, 500);
  }
}
