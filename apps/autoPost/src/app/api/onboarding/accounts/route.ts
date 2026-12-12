import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { headers } from "next/headers";

/**
 * GET /api/onboarding/accounts
 * Returns the user's connected accounts together with any existing
 * posting schedules and approval settings, plus the user's email.
 * Used to render (and pre-fill) the Schedule (Step 6) and Approval
 * (Step 7) onboarding cards.
 */
export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ accounts: [], userEmail: null });
  }

  const accounts = await db.connectedAccount.findMany({
    where: { userId: session.user.id, isConnected: true },
    select: {
      id: true,
      platform: true,
      username: true,
      displayName: true,
      profileImage: true,
      schedules: {
        select: { dayOfWeek: true, scheduledTime: true, timezone: true, isActive: true },
      },
      settings: {
        select: {
          approvalMode: true,
          waitDurationMinutes: true,
          notificationEmail: true,
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json({
    accounts,
    userEmail: session.user.email ?? null,
  });
}
