import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

const DEFAULT_NOTIFICATIONS = {
  approvalRequests: true,
  uploadSuccesses: true,
  uploadFailures: true,
  accountIssues: true,
} as const;

/**
 * GET /api/settings
 * Single round-trip for the Settings page: profile, notification prefs,
 * and connected accounts with schedules + approval settings.
 */
export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [prefs, accounts] = await Promise.all([
    db.notificationPreference.findUnique({
      where: { userId: session.user.id },
      select: {
        approvalRequests: true,
        uploadSuccesses: true,
        uploadFailures: true,
        accountIssues: true,
      },
    }),
    db.connectedAccount.findMany({
      where: { userId: session.user.id },
      select: {
        id: true,
        platform: true,
        username: true,
        displayName: true,
        profileImage: true,
        isConnected: true,
        accountState: true,
        schedules: {
          select: {
            dayOfWeek: true,
            scheduledTime: true,
            timezone: true,
            isActive: true,
          },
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
    }),
  ]);

  return NextResponse.json({
    profile: {
      name: session.user.name ?? null,
      email: session.user.email ?? null,
      emailVerified: session.user.emailVerified ?? false,
    },
    notifications: prefs ?? DEFAULT_NOTIFICATIONS,
    accounts,
  });
}
