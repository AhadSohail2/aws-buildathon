import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

/**
 * DELETE /api/user/account
 * Wipe this store's Social Sync data. Does not delete the Karobar account.
 */
export async function DELETE() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = session.user.id;

  await db.$transaction(async (tx) => {
    const accounts = await tx.connectedAccount.findMany({
      where: { userId },
      select: { id: true },
    });
    const accountIds = accounts.map((a) => a.id);

    const posts = await tx.generatedPost.findMany({
      where: { userId },
      select: { id: true },
    });
    const postIds = posts.map((p) => p.id);

    const plans = await tx.contentPlan.findMany({
      where: { userId },
      select: { id: true },
    });
    const planIds = plans.map((p) => p.id);

    if (postIds.length > 0) {
      await tx.approvalToken.deleteMany({ where: { postId: { in: postIds } } });
      await tx.uploadedMedia.deleteMany({ where: { postId: { in: postIds } } });
      await tx.generatedPostMetadata.deleteMany({
        where: { postId: { in: postIds } },
      });
      await tx.postFeedback.deleteMany({ where: { postId: { in: postIds } } });
      await tx.postEdit.deleteMany({ where: { postId: { in: postIds } } });
      await tx.generationHistory.deleteMany({
        where: { postId: { in: postIds } },
      });
    }

    await tx.generatedPost.deleteMany({ where: { userId } });

    if (planIds.length > 0) {
      await tx.contentPlanItem.deleteMany({ where: { planId: { in: planIds } } });
    }
    await tx.contentPlan.deleteMany({ where: { userId } });

    if (accountIds.length > 0) {
      await tx.missEvent.deleteMany({ where: { accountId: { in: accountIds } } });
      await tx.accountSchedule.deleteMany({
        where: { accountId: { in: accountIds } },
      });
      await tx.accountBrandAnalysis.deleteMany({
        where: { accountId: { in: accountIds } },
      });
      await tx.accountSetting.deleteMany({
        where: { accountId: { in: accountIds } },
      });
      await tx.platformMetric.deleteMany({
        where: { accountId: { in: accountIds } },
      });
      await tx.refreshJob.deleteMany({ where: { accountId: { in: accountIds } } });
      await tx.agentRunLog.deleteMany({ where: { accountId: { in: accountIds } } });
      await tx.trackedPost.deleteMany({ where: { accountId: { in: accountIds } } });
      await tx.postingStreak.deleteMany({
        where: { accountId: { in: accountIds } },
      });
      await tx.aIMemory.deleteMany({ where: { accountId: { in: accountIds } } });
    }

    await tx.connectedAccount.deleteMany({ where: { userId } });

    await tx.generationHistory.deleteMany({ where: { userId } });
    await tx.postFeedback.deleteMany({ where: { userId } });
    await tx.postEdit.deleteMany({ where: { userId } });
    await tx.aIMemory.deleteMany({ where: { userId } });
    await tx.missEvent.deleteMany({ where: { userId } });
    await tx.agentRunLog.deleteMany({ where: { userId } });
    await tx.notification.deleteMany({ where: { userId } });
    await tx.emailLog.deleteMany({ where: { userId } });
    await tx.notificationPreference.deleteMany({ where: { userId } });
    await tx.analysisJob.deleteMany({ where: { userId } });
    await tx.brandProfile.deleteMany({ where: { userId } });
  });

  return NextResponse.json({ success: true });
}
