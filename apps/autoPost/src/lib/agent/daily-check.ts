import { db } from "@/lib/db";
import type { AgentAction, Prisma } from "@prisma/client";
import { decrypt } from "@/lib/encryption";
import {
  fetchInstagramPostTimestamps,
  type InstagramPostTime,
} from "@/lib/instagram/fetch-media";
import { generatePost, PostGenerationError } from "@/lib/ai/generate-post";
import { evaluateSchedule, getLocalDateInTz } from "./schedule";
import { routeGeneratedPost, type RouteAction } from "./approval";
import { recordPostForStreak } from "./streak";
import {
  BRAND_ANALYSIS_STALE_DAYS,
  triggerBrandAnalysisRefresh,
} from "./brand-refresh";

/**
 * Miss Detection Agent core (Feature 8.2).
 *
 * Implements the per-account check sequence behind the hourly cron:
 *   schedule → time → duplicate-run → post detection → generate → route → log.
 *
 * The cron wrapper (`trigger/daily-check.ts`) just calls {@link runDailyCheck};
 * keeping the logic here makes it testable and reusable. Every account is
 * processed independently and defensively — one account failing never aborts
 * the run for the others.
 */

/** Active account shape we load for the agent. */
const accountInclude = {
  schedules: true,
  settings: true,
  brandAnalysis: { select: { lastAnalyzedAt: true } },
} satisfies Prisma.ConnectedAccountInclude;

type AgentAccount = Prisma.ConnectedAccountGetPayload<{
  include: typeof accountInclude;
}>;

export interface AccountRunResult {
  accountId: string;
  actionTaken: AgentAction;
  skipReason?: string;
  postId?: string;
  error?: string;
}

export interface DailyCheckSummary {
  checked: number;
  results: AccountRunResult[];
}

/** Map the approval router's outcome to the agent-log action enum. */
function actionFromRoute(action: RouteAction): AgentAction {
  switch (action) {
    case "AUTO_POSTED":
      return "AUTO_POSTED";
    case "NOTIFY_SENT":
      return "NOTIFY_SENT";
    case "DRAFT_SENT":
      return "DRAFT_SENT";
    case "FAILED":
      return "FAILED";
  }
}

async function writeRunLog(
  account: AgentAccount,
  data: {
    actionTaken: AgentAction;
    skipReason?: string;
    postId?: string;
    error?: string;
    detail?: Prisma.InputJsonValue;
  }
): Promise<void> {
  try {
    await db.agentRunLog.create({
      data: {
        userId: account.userId,
        accountId: account.id,
        actionTaken: data.actionTaken,
        skipReason: data.skipReason ?? null,
        postId: data.postId ?? null,
        error: data.error ?? null,
        detail: data.detail,
      },
    });
  } catch (e) {
    console.error("[daily-check] failed to write AgentRunLog:", (e as Error).message);
  }
}

/**
 * Duplicate-run prevention (Feature 8.2 Step 3).
 *
 * The agent has "acted" today if any prior log for this account on today's
 * local date has a meaningful `actionTaken` (anything other than NONE). Skip
 * logs are recorded as NONE so an earlier "not yet check time" run never
 * blocks a later, valid run on the same day.
 */
async function hasActedToday(
  accountId: string,
  tz: string,
  today: string
): Promise<boolean> {
  // Look back far enough to cover any timezone offset for "today".
  const since = new Date(Date.now() - 36 * 60 * 60 * 1000);
  const logs = await db.agentRunLog.findMany({
    where: {
      accountId,
      actionTaken: { not: "NONE" },
      runAt: { gte: since },
    },
    select: { runAt: true },
  });
  return logs.some((l) => getLocalDateInTz(l.runAt, tz) === today);
}

interface DetectionResult {
  posted: boolean;
  via: "tracked" | "api" | null;
  platformPostId?: string;
  postedAt?: Date;
  /** Set when platform detection failed and the verdict is unreliable. */
  error?: string;
}

/** Has a TrackedPost already been recorded for this account on `today`? */
async function detectFromTrackedPosts(
  accountId: string,
  tz: string,
  today: string
): Promise<DetectionResult> {
  const since = new Date(Date.now() - 36 * 60 * 60 * 1000);
  const tracked = await db.trackedPost.findMany({
    where: { accountId, postedAt: { gte: since } },
    select: { postedAt: true, platformPostId: true },
  });
  const match = tracked.find((t) => getLocalDateInTz(t.postedAt, tz) === today);
  if (match) {
    return {
      posted: true,
      via: "tracked",
      platformPostId: match.platformPostId ?? undefined,
      postedAt: match.postedAt,
    };
  }
  return { posted: false, via: null };
}

/** Ask the Instagram API whether any recent post is from `today`. */
function findTodaysPost(
  posts: InstagramPostTime[],
  tz: string,
  today: string
): InstagramPostTime | null {
  return (
    posts.find((p) => getLocalDateInTz(new Date(p.timestamp), tz) === today) ??
    null
  );
}

/**
 * Decide whether a post already exists for `today` (Feature 8.2 Step 4).
 * Checks TrackedPost first, then the platform API for Instagram.
 */
async function detectPostedToday(
  account: AgentAccount,
  tz: string,
  today: string
): Promise<DetectionResult> {
  const tracked = await detectFromTrackedPosts(account.id, tz, today);
  if (tracked.posted) return tracked;

  if (account.platform === "INSTAGRAM" && account.accessToken && account.platformUserId) {
    let token: string;
    try {
      token = decrypt(account.accessToken);
    } catch (e) {
      return { posted: false, via: null, error: `Token decrypt failed: ${(e as Error).message}` };
    }

    try {
      const posts = await fetchInstagramPostTimestamps(token, account.platformUserId);
      const todays = findTodaysPost(posts, tz, today);
      if (todays) {
        return {
          posted: true,
          via: "api",
          platformPostId: todays.id,
          postedAt: new Date(todays.timestamp),
        };
      }
      return { posted: false, via: null };
    } catch (e) {
      // Unreliable verdict — surface the error so the caller skips this run
      // rather than risk a duplicate post.
      return { posted: false, via: null, error: (e as Error).message };
    }
  }

  return { posted: false, via: null };
}

function isAnalysisStale(lastAnalyzedAt: Date | null | undefined): boolean {
  if (!lastAnalyzedAt) return true;
  const ageMs = Date.now() - lastAnalyzedAt.getTime();
  return ageMs > BRAND_ANALYSIS_STALE_DAYS * 24 * 60 * 60 * 1000;
}

/**
 * Run the full check sequence for a single connected account.
 * Always resolves (never throws) and always writes exactly one AgentRunLog.
 */
export async function processAccount(
  account: AgentAccount,
  now: Date = new Date()
): Promise<AccountRunResult> {
  // Steps 1 & 2 — schedule + time check.
  const decision = evaluateSchedule(account.schedules, now);
  const tz = decision.timezone;
  const today = decision.localDate;

  if (!decision.proceed) {
    await writeRunLog(account, {
      actionTaken: "NONE",
      skipReason: decision.skipReason,
      detail: { tz, localDate: today, localTime: decision.localTime },
    });
    return { accountId: account.id, actionTaken: "NONE", skipReason: decision.skipReason };
  }

  // Step 3 — duplicate-run prevention.
  if (await hasActedToday(account.id, tz, today)) {
    await writeRunLog(account, {
      actionTaken: "NONE",
      skipReason: "ALREADY_ACTED_TODAY",
      detail: { tz, localDate: today },
    });
    return { accountId: account.id, actionTaken: "NONE", skipReason: "ALREADY_ACTED_TODAY" };
  }

  // Step 4 — post detection.
  const detection = await detectPostedToday(account, tz, today);

  if (detection.error) {
    // Could not verify on-platform; skip safely and retry next hour.
    await writeRunLog(account, {
      actionTaken: "NONE",
      skipReason: "DETECTION_ERROR",
      error: detection.error,
      detail: { tz, localDate: today },
    });
    return {
      accountId: account.id,
      actionTaken: "NONE",
      skipReason: "DETECTION_ERROR",
      error: detection.error,
    };
  }

  if (detection.posted) {
    // User (or a previous run) already posted today — record + streak, no generation.
    if (detection.via === "api") {
      try {
        await db.trackedPost.create({
          data: {
            accountId: account.id,
            platformPostId: detection.platformPostId ?? null,
            source: "MANUAL",
            postedAt: detection.postedAt ?? now,
          },
        });
      } catch (e) {
        console.error("[daily-check] failed to record detected post:", (e as Error).message);
      }
    }
    try {
      await recordPostForStreak(account.id, detection.postedAt ?? now, tz);
    } catch (e) {
      console.error("[daily-check] streak update failed:", (e as Error).message);
    }

    await writeRunLog(account, {
      actionTaken: "DETECTED_EXISTING",
      detail: { tz, localDate: today, via: detection.via },
    });
    return { accountId: account.id, actionTaken: "DETECTED_EXISTING" };
  }

  // Step 5 — brand-analysis staleness (Feature 6.3). When stale, kick off a
  // refresh in the background (non-blocking): this run generates with current
  // data; subsequent runs benefit from the refreshed analysis.
  const analysisStale = isAnalysisStale(account.brandAnalysis?.lastAnalyzedAt);
  if (analysisStale && account.platform === "INSTAGRAM") {
    try {
      await triggerBrandAnalysisRefresh(account.id);
    } catch (e) {
      console.error(
        "[daily-check] failed to trigger brand-analysis refresh:",
        (e as Error).message
      );
    }
  }

  // Steps 6 & 7 — content-plan brief (resolved inside the pipeline) + generation.
  let postId: string | undefined;
  try {
    const result = await generatePost({
      userId: account.userId,
      accountId: account.id,
      generationReason: "MISSED_POST",
      scheduledFor: now,
      timezone: tz,
    });
    postId = result.post.id;
  } catch (e) {
    const err = e as PostGenerationError;
    await writeRunLog(account, {
      actionTaken: "FAILED",
      postId: err.postId ?? undefined,
      error: err.message,
      detail: { tz, localDate: today, stage: "generation", analysisStale },
    });
    return {
      accountId: account.id,
      actionTaken: "FAILED",
      postId: err.postId ?? undefined,
      error: err.message,
    };
  }

  // Step 8 — route approval. WhatsApp admin → YES wait (no auto-upload / timer).
  // Otherwise ApprovalMode (email, AUTO_UPLOAD, or draft-only).
  const route = await routeGeneratedPost(postId, { timezone: tz });
  const actionTaken = actionFromRoute(route.action);

  // Step 9 — log.
  await writeRunLog(account, {
    actionTaken,
    postId,
    error: route.error,
    detail: { tz, localDate: today, mode: route.action, analysisStale },
  });

  return {
    accountId: account.id,
    actionTaken,
    postId,
    error: route.error,
  };
}

/**
 * Process every active connected account once. "Active" means the account is
 * connected and in the ACTIVE state (token-expired/disconnected accounts are
 * skipped — they need reauth before the agent can act).
 */
export async function runDailyCheck(
  now: Date = new Date()
): Promise<DailyCheckSummary> {
  const accounts = await db.connectedAccount.findMany({
    where: { isConnected: true, accountState: "ACTIVE" },
    include: accountInclude,
  });

  const results: AccountRunResult[] = [];
  for (const account of accounts) {
    try {
      results.push(await processAccount(account, now));
    } catch (e) {
      // Defensive: processAccount shouldn't throw, but never let one account
      // abort the whole run.
      console.error(
        `[daily-check] unhandled error for account ${account.id}:`,
        (e as Error).message
      );
      await writeRunLog(account, {
        actionTaken: "FAILED",
        error: (e as Error).message,
        detail: { stage: "process" },
      });
      results.push({
        accountId: account.id,
        actionTaken: "FAILED",
        error: (e as Error).message,
      });
    }
  }

  return { checked: accounts.length, results };
}
