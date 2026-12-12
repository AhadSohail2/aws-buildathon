import { TimerOff } from "lucide-react";
import { ResultShell } from "../_components/result-shell";

/**
 * /posts/link-expired — shown when an approval link is invalid or past its
 * wait window. If the window lapsed, the post may already have been auto-posted.
 */
export default function LinkExpiredPage() {
  return (
    <ResultShell
      tone="neutral"
      icon={<TimerOff className="h-8 w-8" />}
      title="This link has expired"
      message="The approval window for this post has closed. If the wait time lapsed, we may have already published it automatically. Check your posts to see its status."
      primary={{ href: "/posts", label: "View my posts" }}
      secondary={{ href: "/dashboard", label: "Back to dashboard" }}
    />
  );
}
