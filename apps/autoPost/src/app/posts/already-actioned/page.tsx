import { CheckCheck } from "lucide-react";
import { ResultShell } from "../_components/result-shell";

/**
 * /posts/already-actioned — shown when an approval link was already used
 * (approved or rejected) on a previous click.
 */
export default function AlreadyActionedPage() {
  return (
    <ResultShell
      tone="neutral"
      icon={<CheckCheck className="h-8 w-8" />}
      title="You've already handled this post"
      message="This approval link was already used, so there's nothing left to do here. Head to your posts to see the latest status."
      primary={{ href: "/posts", label: "View my posts" }}
      secondary={{ href: "/dashboard", label: "Back to dashboard" }}
    />
  );
}
