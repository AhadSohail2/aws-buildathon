import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { claimApprovalToken } from "@/lib/agent/approval";
import { sendPostRejectedEmail } from "@/lib/email";
import { formatPlatformName } from "@/lib/ai/platform-constraints";

/**
 * GET /api/agent/reject/[token] — reject a pending post from an email link (Feature 5.2).
 *
 * Validates the one-time token, marks it used (REJECTED), sets the post to
 * REJECTED, and emails a confirmation. Nothing is published and the streak is
 * never touched. No auth: the token is the capability.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const appUrl = process.env.SOCIAL_APP_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3003";

  const claim = await claimApprovalToken(token, "REJECTED");
  if (!claim.ok) {
    const target =
      claim.reason === "already_used" ? "already-actioned" : "link-expired";
    return NextResponse.redirect(`${appUrl}/posts/${target}`);
  }

  const postId = claim.post.id;

  await db.generatedPost.update({
    where: { id: postId },
    data: { status: "REJECTED" },
  });

  const post = await db.generatedPost.findUnique({
    where: { id: postId },
    include: {
      account: { include: { settings: true } },
      user: { select: { email: true } },
    },
  });

  const recipient =
    post?.account.settings?.notificationEmail ?? post?.user.email ?? null;
  if (post && recipient) {
    await sendPostRejectedEmail({
      userId: post.userId,
      to: recipient,
      platform: formatPlatformName(post.account.platform),
      studioUrl: `${appUrl}/studio?post=${postId}`,
    });
  }

  return NextResponse.redirect(`${appUrl}/posts/rejected`);
}
