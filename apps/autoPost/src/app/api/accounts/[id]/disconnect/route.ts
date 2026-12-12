import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * POST /api/accounts/[id]/disconnect
 * Mark a connected account as disconnected and clear stored tokens.
 */
export async function POST(_req: Request, context: RouteContext) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;

  const account = await db.connectedAccount.findFirst({
    where: { id, userId: session.user.id },
    select: { id: true, isConnected: true },
  });

  if (!account) {
    return NextResponse.json(
      { error: "Account not found or does not belong to you." },
      { status: 404 }
    );
  }

  if (!account.isConnected) {
    return NextResponse.json({ success: true, alreadyDisconnected: true });
  }

  await db.connectedAccount.update({
    where: { id },
    data: {
      isConnected: false,
      accountState: "DISCONNECTED",
      accessToken: null,
      refreshToken: null,
      tokenExpiresAt: null,
    },
  });

  return NextResponse.json({ success: true });
}
