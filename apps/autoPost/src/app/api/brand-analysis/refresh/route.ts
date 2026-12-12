import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  getRefreshRateLimit,
  triggerBrandAnalysisRefresh,
} from "@/lib/agent/brand-refresh";

/**
 * POST /api/brand-analysis/refresh — manually refresh an account's brand
 * analysis (Feature 6.3 / 7.2).
 *
 * Body: { accountId: string }
 *
 * Rate limited to 1 refresh per account per 24h. Enqueues the durable
 * `brand-analysis` Trigger.dev task and returns the RefreshJob id so the UI can
 * poll/await completion.
 */
interface RefreshBody {
  accountId?: string;
}

export async function POST(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as RefreshBody;
  const { accountId } = body;

  if (!accountId || typeof accountId !== "string") {
    return NextResponse.json({ error: "accountId is required." }, { status: 400 });
  }

  // Ownership check.
  const account = await db.connectedAccount.findFirst({
    where: { id: accountId, userId: session.user.id },
    select: { id: true, platform: true, isConnected: true, accessToken: true },
  });
  if (!account) {
    return NextResponse.json(
      { error: "Account not found or does not belong to you." },
      { status: 404 }
    );
  }

  if (account.platform !== "INSTAGRAM") {
    return NextResponse.json(
      { error: "Brand analysis is only available for Instagram accounts." },
      { status: 400 }
    );
  }
  if (!account.isConnected || !account.accessToken) {
    return NextResponse.json(
      { error: "Reconnect this account before refreshing its analysis." },
      { status: 400 }
    );
  }

  // Rate limit: 1 per 24h per account.
  const rate = await getRefreshRateLimit(accountId);
  if (rate.limited) {
    return NextResponse.json(
      {
        error: "Analysis was refreshed recently. Try again later.",
        retryAt: rate.retryAt?.toISOString() ?? null,
      },
      { status: 429 }
    );
  }

  const result = await triggerBrandAnalysisRefresh(accountId);
  if (!result.triggered) {
    return NextResponse.json(
      { error: result.error ?? "Failed to start analysis refresh." },
      { status: 502 }
    );
  }

  return NextResponse.json({
    success: true,
    refreshJobId: result.refreshJobId,
  });
}
