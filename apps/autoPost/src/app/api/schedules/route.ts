import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { headers } from "next/headers";
import {
  TIME_RE,
  DEFAULT_CHECK_TIME,
  isValidTimezone,
} from "@/lib/agent/schedule";

/**
 * PUT /api/schedules — update a connected account's posting schedule from
 * Settings (Feature 4.3).
 *
 * Body:
 *  {
 *    accountId: string;
 *    days: number[];        // JS getDay() convention: 0 = Sun … 6 = Sat (>= 1)
 *    time?: string | null;  // "HH:MM" 24h; null => default check time
 *    timezone: string;      // IANA identifier
 *    isActive?: boolean;    // default true
 *  }
 *
 * Replaces the account's schedule rows (one per day). Streak state is never
 * touched, so updating a schedule does not reset the streak.
 */

interface UpdateScheduleBody {
  accountId?: string;
  days?: unknown;
  time?: string | null;
  timezone?: string;
  isActive?: boolean;
}

export async function PUT(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as UpdateScheduleBody;
  const { accountId } = body;

  if (!accountId || typeof accountId !== "string") {
    return NextResponse.json(
      { error: "accountId is required." },
      { status: 400 }
    );
  }

  // Ownership check.
  const account = await db.connectedAccount.findFirst({
    where: { id: accountId, userId: session.user.id },
    select: { id: true },
  });
  if (!account) {
    return NextResponse.json(
      { error: "Account not found or does not belong to you." },
      { status: 404 }
    );
  }

  // Validate days: at least one, all within 0..6.
  const rawDays = Array.isArray(body.days) ? body.days : [];
  const days = Array.from(new Set(rawDays)).filter(
    (d): d is number => typeof d === "number"
  );
  if (
    days.length === 0 ||
    days.some((d) => !Number.isInteger(d) || d < 0 || d > 6)
  ) {
    return NextResponse.json(
      { error: "Please select at least one valid posting day." },
      { status: 400 }
    );
  }

  // Validate time.
  if (body.time != null && !TIME_RE.test(body.time)) {
    return NextResponse.json(
      { error: "Invalid time format. Use HH:MM." },
      { status: 400 }
    );
  }

  // Validate timezone.
  if (!isValidTimezone(body.timezone)) {
    return NextResponse.json(
      { error: "A valid IANA timezone is required." },
      { status: 400 }
    );
  }

  const isActive = body.isActive ?? true;
  const scheduledTime =
    body.time && TIME_RE.test(body.time) ? body.time : DEFAULT_CHECK_TIME;
  const timezone = body.timezone;

  await db.$transaction([
    db.accountSchedule.deleteMany({ where: { accountId } }),
    db.accountSchedule.createMany({
      data: days
        .sort((a, b) => a - b)
        .map((dayOfWeek) => ({
          accountId,
          dayOfWeek,
          scheduledTime,
          timezone,
          isActive,
        })),
    }),
  ]);

  const schedules = await db.accountSchedule.findMany({
    where: { accountId },
    orderBy: { dayOfWeek: "asc" },
  });

  return NextResponse.json({ success: true, schedules });
}
