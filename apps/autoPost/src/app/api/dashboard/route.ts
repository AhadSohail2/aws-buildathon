import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Platform, PostStatus } from "@prisma/client";

/**
 * GET /api/dashboard
 *
 * Aggregates everything the dashboard needs in one round-trip, all from real
 * data: headline metrics (streak / next post / last post / posted this week),
 * a couple of spotlight posts that need attention, connected accounts, the
 * upcoming content plan, and a recent-activity feed derived from post status
 * changes.
 */

function toPlatform(platform: Platform): string {
  return platform.toLowerCase();
}

function platformName(platform: Platform): string {
  switch (platform) {
    case "INSTAGRAM":
      return "Instagram";
    case "LINKEDIN":
      return "LinkedIn";
    case "FACEBOOK":
      return "Facebook";
    case "TWITTER":
      return "Twitter";
    case "TIKTOK":
      return "TikTok";
    default:
      return platform;
  }
}

/** Human-readable activity line for a post, based on its current status. */
function activityText(status: PostStatus, platform: Platform): string {
  const name = platformName(platform);
  switch (status) {
    case "DRAFT":
      return `Saved a ${name} draft`;
    case "GENERATED":
      return `AI drafted a ${name} post — review it`;
    case "PENDING_APPROVAL":
      return `AI drafted a ${name} post — pending your approval`;
    case "APPROVED":
      return `Approved a ${name} post — scheduled to publish`;
    case "UPLOADED":
      return `Posted to ${name}`;
    case "REJECTED":
      return `Rejected a ${name} post`;
    case "FAILED":
      return `A ${name} post failed to publish`;
    default:
      return `Updated a ${name} post`;
  }
}

export async function GET() {
  const empty = {
    user: { name: null as string | null },
    metrics: {
      streak: 0,
      longestStreak: 0,
      nextPost: null,
      lastPostAt: null,
      postedThisWeek: 0,
    },
    spotlight: [],
    accounts: [],
    upcoming: [],
    activity: [],
  };

  try {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = session.user.id;
  empty.user.name = session.user.name ?? null;

  const accountsRaw = await db.connectedAccount.findMany({
    where: { userId, isConnected: true },
    select: {
      id: true,
      platform: true,
      username: true,
      displayName: true,
      profileImage: true,
      accountState: true,
    },
    orderBy: { createdAt: "asc" },
  });
  const accountIds = accountsRaw.map((a) => a.id);

  const now = new Date();
  const startOfToday = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
  // Monday as the first day of the week.
  const startOfWeek = new Date(startOfToday);
  startOfWeek.setUTCDate(
    startOfToday.getUTCDate() - ((startOfToday.getUTCDay() + 6) % 7)
  );

  const [
    streaks,
    lastTracked,
    lastPublished,
    postedThisWeek,
    nextScheduledPost,
    nextPlanItem,
    pendingPosts,
    recentPosts,
    upcomingRaw,
  ] = await Promise.all([
    accountIds.length
      ? db.postingStreak.findMany({
          where: { accountId: { in: accountIds } },
          select: { currentStreak: true, longestStreak: true },
        })
      : Promise.resolve([]),
    accountIds.length
      ? db.trackedPost.findFirst({
          where: { accountId: { in: accountIds } },
          orderBy: { postedAt: "desc" },
          select: { postedAt: true },
        })
      : Promise.resolve(null),
    db.generatedPost.findFirst({
      where: { userId, publishedAt: { not: null } },
      orderBy: { publishedAt: "desc" },
      select: { publishedAt: true },
    }),
    accountIds.length
      ? db.trackedPost.count({
          where: {
            accountId: { in: accountIds },
            postedAt: { gte: startOfWeek },
          },
        })
      : Promise.resolve(0),
    db.generatedPost.findFirst({
      where: {
        userId,
        status: { in: ["APPROVED", "PENDING_APPROVAL", "GENERATED"] },
        scheduledFor: { gt: now },
      },
      orderBy: { scheduledFor: "asc" },
      select: {
        scheduledFor: true,
        account: { select: { platform: true } },
      },
    }),
    db.contentPlanItem.findFirst({
      where: {
        plan: { userId },
        scheduledDate: { gte: startOfToday },
        status: { in: ["PENDING", "GENERATED"] },
      },
      orderBy: { scheduledDate: "asc" },
      select: {
        scheduledDate: true,
        topic: true,
        plan: { select: { account: { select: { platform: true } } } },
      },
    }),
    db.generatedPost.findMany({
      where: { userId, status: { in: ["PENDING_APPROVAL", "GENERATED"] } },
      orderBy: { updatedAt: "desc" },
      take: 2,
      select: {
        id: true,
        status: true,
        caption: true,
        imageUrl: true,
        scheduledFor: true,
        account: { select: { platform: true } },
      },
    }),
    db.generatedPost.findMany({
      where: { userId, status: { not: "DELETED" } },
      orderBy: { updatedAt: "desc" },
      take: 6,
      select: {
        id: true,
        status: true,
        caption: true,
        imageUrl: true,
        scheduledFor: true,
        updatedAt: true,
        account: { select: { platform: true } },
      },
    }),
    db.contentPlanItem.findMany({
      where: { plan: { userId }, scheduledDate: { gte: startOfToday } },
      orderBy: { scheduledDate: "asc" },
      take: 4,
      select: {
        id: true,
        topic: true,
        goal: true,
        status: true,
        scheduledDate: true,
        plan: { select: { account: { select: { platform: true } } } },
      },
    }),
  ]);

  const streak = streaks.reduce((max, s) => Math.max(max, s.currentStreak), 0);
  const longestStreak = streaks.reduce(
    (max, s) => Math.max(max, s.longestStreak),
    0
  );

  const lastPostAt =
    lastTracked?.postedAt ?? lastPublished?.publishedAt ?? null;

  // Next post: earliest of an explicitly-scheduled post and the next plan item.
  let nextPost: { at: Date; platform: string; label: string | null } | null =
    null;
  if (nextScheduledPost?.scheduledFor) {
    nextPost = {
      at: nextScheduledPost.scheduledFor,
      platform: toPlatform(nextScheduledPost.account.platform),
      label: null,
    };
  }
  if (nextPlanItem?.scheduledDate) {
    const planAt = nextPlanItem.scheduledDate;
    if (!nextPost || planAt.getTime() < nextPost.at.getTime()) {
      nextPost = {
        at: planAt,
        platform: toPlatform(nextPlanItem.plan.account.platform),
        label: nextPlanItem.topic ?? null,
      };
    }
  }

  // Spotlight: pending posts first, then fill to 2 from the most recent posts.
  const spotlightMap = new Map<string, (typeof pendingPosts)[number]>();
  for (const p of pendingPosts) spotlightMap.set(p.id, p);
  for (const p of recentPosts) {
    if (spotlightMap.size >= 2) break;
    if (!spotlightMap.has(p.id)) {
      spotlightMap.set(p.id, {
        id: p.id,
        status: p.status,
        caption: p.caption,
        imageUrl: p.imageUrl,
        scheduledFor: p.scheduledFor,
        account: p.account,
      });
    }
  }
  const spotlight = Array.from(spotlightMap.values())
    .slice(0, 2)
    .map((p) => ({
      id: p.id,
      platform: toPlatform(p.account.platform),
      status: p.status.toLowerCase(),
      imageUrl: p.imageUrl,
      caption: p.caption ?? "",
      scheduledFor: p.scheduledFor,
    }));

  const accounts = accountsRaw.map((a) => ({
    id: a.id,
    platform: toPlatform(a.platform),
    username: a.username,
    displayName: a.displayName,
    profileImage: a.profileImage,
    accountState: a.accountState.toLowerCase(),
  }));

  const upcoming = upcomingRaw.map((item) => ({
    id: item.id,
    topic: item.topic,
    goal: item.goal,
    platform: toPlatform(item.plan.account.platform),
    scheduledDate: item.scheduledDate
      ? item.scheduledDate.toISOString().slice(0, 10)
      : null,
    status: item.status.toLowerCase(),
  }));

  const activity = recentPosts.slice(0, 5).map((p) => ({
    id: p.id,
    text: activityText(p.status, p.account.platform),
    at: p.updatedAt,
  }));

  return NextResponse.json({
    user: { name: session.user.name ?? null },
    metrics: {
      streak,
      longestStreak,
      nextPost,
      lastPostAt,
      postedThisWeek,
    },
    spotlight,
    accounts,
    upcoming,
    activity,
  });
  } catch (err) {
    console.error("[dashboard]", err);
    return NextResponse.json(empty);
  }
}
