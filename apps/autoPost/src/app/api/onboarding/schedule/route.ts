import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { headers } from "next/headers";

interface ScheduleAccountInput {
  accountId: string;
  // JS Date.getDay() convention: 0 = Sunday ... 6 = Saturday
  days: number[];
  // "HH:MM" 24h, or null to default to end of day (23:59)
  time: string | null;
  timezone: string;
}

interface ScheduleBody {
  accounts?: ScheduleAccountInput[];
}

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DEFAULT_CHECK_TIME = "23:59";

// POST /api/onboarding/schedule
export async function POST(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ success: true });
  }

  const body = (await req.json().catch(() => ({}))) as ScheduleBody;
  const accountsInput = Array.isArray(body.accounts) ? body.accounts : [];

  // Validate ownership of every account up front.
  const accountIds = accountsInput.map((a) => a.accountId);
  if (accountIds.length > 0) {
    const owned = await db.connectedAccount.findMany({
      where: { id: { in: accountIds }, userId: session.user.id },
      select: { id: true },
    });
    const ownedIds = new Set(owned.map((a) => a.id));
    const unauthorized = accountIds.find((id) => !ownedIds.has(id));
    if (unauthorized) {
      return NextResponse.json(
        { error: "One or more accounts do not belong to you." },
        { status: 403 }
      );
    }
  }

  // Validate payloads before writing anything.
  for (const acc of accountsInput) {
    const uniqueDays = Array.from(new Set(acc.days));
    if (uniqueDays.length === 0 || uniqueDays.some((d) => d < 0 || d > 6)) {
      return NextResponse.json(
        { error: "Please select at least one valid posting day." },
        { status: 400 }
      );
    }
    if (acc.time != null && !TIME_RE.test(acc.time)) {
      return NextResponse.json(
        { error: "Invalid time format. Use HH:MM." },
        { status: 400 }
      );
    }
    if (!acc.timezone || typeof acc.timezone !== "string") {
      return NextResponse.json(
        { error: "A timezone is required." },
        { status: 400 }
      );
    }
  }

  // Replace schedule rows per account (one row per selected day).
  for (const acc of accountsInput) {
    const uniqueDays = Array.from(new Set(acc.days)).sort((a, b) => a - b);
    const scheduledTime = acc.time && TIME_RE.test(acc.time) ? acc.time : DEFAULT_CHECK_TIME;

    await db.$transaction([
      db.accountSchedule.deleteMany({ where: { accountId: acc.accountId } }),
      db.accountSchedule.createMany({
        data: uniqueDays.map((dayOfWeek) => ({
          accountId: acc.accountId,
          dayOfWeek,
          scheduledTime,
          timezone: acc.timezone,
          isActive: true,
        })),
      }),
    ]);
  }

  await db.brandProfile.update({
    where: { userId: session.user.id },
    data: { onboardingStep: 6 },
  });

  return NextResponse.json({ success: true });
}
