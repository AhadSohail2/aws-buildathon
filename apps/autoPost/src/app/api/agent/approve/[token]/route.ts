import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { claimApprovalToken } from "@/lib/agent/approval";
import { publishGeneratedPost } from "@/lib/agent/publish-post";
import { sendPostApprovedEmail } from "@/lib/email";

/**
 * GET /api/agent/approve/[token] — approve & publish from an email link (Feature 5.2).
 *
 * Validates the one-time token, marks it used (APPROVED), publishes the post,
 * and redirects to a public-friendly result page. No auth: the token is the
 * capability, so the link works straight from the recipient's inbox.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const appUrl = process.env.SOCIAL_APP_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3003";

  const claim = await claimApprovalToken(token, "APPROVED");
  if (!claim.ok) {
    const target =
      claim.reason === "already_used" ? "already-actioned" : "link-expired";
    return NextResponse.redirect(`${appUrl}/posts/${target}`);
  }

  const postId = claim.post.id;

  // Reflect the explicit approval before publishing; publishGeneratedPost then
  // moves it to UPLOADED on success / FAILED on error.
  await db.generatedPost.update({
    where: { id: postId },
    data: { status: "APPROVED" },
  });

  const outcome = await publishGeneratedPost(postId);

  if (!outcome.ok) {
    // Token is already consumed; surface the approval result but flag that the
    // publish itself failed so the page can soften its message.
    return NextResponse.redirect(
      `${appUrl}/posts/approved?postId=${postId}&published=0`
    );
  }

  if (outcome.context.recipientEmail) {
    await sendPostApprovedEmail({
      userId: outcome.context.userId,
      to: outcome.context.recipientEmail,
      platform: outcome.context.platformName,
      imageUrl: outcome.post.imageUrl,
      caption: outcome.post.caption,
      hashtags: Array.isArray(outcome.post.hashtags)
        ? (outcome.post.hashtags as unknown[]).filter(
            (t): t is string => typeof t === "string"
          )
        : [],
      viewPostUrl: `${appUrl}/posts?highlight=${postId}`,
    });
  }

  return NextResponse.redirect(`${appUrl}/posts/approved?postId=${postId}`);
}
