import { NextResponse } from "next/server";
import { hasInternalSecret } from "@/lib/internal";
import { getInstagramConnection } from "@/lib/internal/instagram-ops";

/**
 * POST /api/internal/instagram/connection
 * Body: { userId }
 * Auth: x-internal-secret
 */
export async function POST(req: Request) {
  if (!hasInternalSecret(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as { userId?: unknown } | null;
  const userId = typeof body?.userId === "string" ? body.userId.trim() : "";
  if (!userId) {
    return NextResponse.json({ error: "userId is required" }, { status: 400 });
  }

  try {
    const result = await getInstagramConnection(userId);
    return NextResponse.json(result);
  } catch (err) {
    console.error("[internal/instagram/connection]", err);
    return NextResponse.json(
      { error: (err as Error).message || "Connection check failed" },
      { status: 500 },
    );
  }
}
