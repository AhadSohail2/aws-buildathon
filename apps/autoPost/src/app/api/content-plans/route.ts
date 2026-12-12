import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";
import { toDateKey } from "@/lib/content-plan/scheduled-dates";

/**
 * GET /api/content-plans
 *
 * Powers the Content Planner page. Returns the signed-in user's connected
 * accounts (with their posting schedules) plus the plan items for one account
 * over a date range.
 *
 * Query params:
 *   accountId  Connected account to load items for. Defaults to the first
 *              connected account (Instagram is the only supported platform today).
 *   start,end  Inclusive "YYYY-MM-DD" range to load items for. When omitted,
 *              all of the account's items are returned.
 *
 * Response: { accounts, accountId, items }
 *   - `accounts` mirrors the onboarding shape so the page can render the
 *     platform filter + non-posting (rest) days from each account's schedule.
 *   - each item carries its latest linked generated post (id + status) so the
 *     dialog can show a "View Post" link for POSTED / generated items.
 */

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((v): v is string => typeof v === "string");
}

export async function GET(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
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
        select: {
          dayOfWeek: true,
          scheduledTime: true,
          timezone: true,
          isActive: true,
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  const url = new URL(req.url);
  const requestedAccountId = url.searchParams.get("accountId");
  const start = url.searchParams.get("start");
  const end = url.searchParams.get("end");

  // Resolve which account's items to load. Honor an explicitly requested
  // account only when it belongs to the user; otherwise fall back to the first.
  const accountId =
    (requestedAccountId &&
      accounts.find((a) => a.id === requestedAccountId)?.id) ||
    accounts[0]?.id ||
    null;

  if (!accountId) {
    return NextResponse.json({ accounts, accountId: null, items: [] });
  }

  const where: Prisma.ContentPlanItemWhereInput = {
    plan: { accountId, userId: session.user.id },
  };

  if (start || end) {
    where.scheduledDate = {};
    if (start) where.scheduledDate.gte = new Date(`${start}T00:00:00.000Z`);
    if (end) where.scheduledDate.lte = new Date(`${end}T00:00:00.000Z`);
  }

  const rows = await db.contentPlanItem.findMany({
    where,
    orderBy: { scheduledDate: "asc" },
    include: {
      generatedPosts: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { id: true, status: true },
      },
    },
  });

  const items = rows.map((item) => {
    const post = item.generatedPosts[0] ?? null;
    return {
      id: item.id,
      planId: item.planId,
      topic: item.topic,
      goal: item.goal,
      description: item.description,
      contentType: item.contentType,
      caption: item.caption,
      hashtags: asStringArray(item.hashtags),
      suggestedCTA: item.suggestedCTA,
      scheduledDate: item.scheduledDate ? toDateKey(item.scheduledDate) : null,
      status: item.status,
      generatedPost: post
        ? { id: post.id, status: post.status }
        : null,
    };
  });

  return NextResponse.json({ accounts, accountId, items });
}
