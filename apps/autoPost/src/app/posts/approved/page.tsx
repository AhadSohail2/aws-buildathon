import { CheckCircle2, Clock } from "lucide-react";
import { ResultShell } from "../_components/result-shell";

/**
 * /posts/approved — shown after a user approves a post from the email link.
 * `published=0` means the approval was recorded but the platform publish
 * failed, so we soften the copy and point them to the studio.
 */
export default async function ApprovedPage({
  searchParams,
}: {
  searchParams: Promise<{ postId?: string; published?: string }>;
}) {
  const { postId, published } = await searchParams;
  const publishFailed = published === "0";

  if (publishFailed) {
    return (
      <ResultShell
        tone="neutral"
        icon={<Clock className="h-8 w-8" />}
        title="Approved — but publishing hit a snag"
        message="We recorded your approval, but the post couldn't be published just yet. Open it in the studio to retry."
        primary={
          postId
            ? { href: `/studio?post=${postId}`, label: "Open in studio" }
            : { href: "/posts", label: "Go to posts" }
        }
      />
    );
  }

  return (
    <ResultShell
      tone="success"
      icon={<CheckCircle2 className="h-8 w-8" />}
      title="Post approved and published"
      message="Nice — your post is now live and your streak keeps going. You can close this tab."
      primary={
        postId
          ? { href: `/posts?highlight=${postId}`, label: "View post" }
          : { href: "/dashboard", label: "Go to dashboard" }
      }
      secondary={{ href: "/dashboard", label: "Back to dashboard" }}
    />
  );
}
