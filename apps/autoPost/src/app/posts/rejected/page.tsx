import { XCircle } from "lucide-react";
import { ResultShell } from "../_components/result-shell";

/** /posts/rejected — shown after a user rejects a post from the email link. */
export default function RejectedPage() {
  return (
    <ResultShell
      tone="danger"
      icon={<XCircle className="h-8 w-8" />}
      title="Post rejected"
      message="Nothing was published and your streak is unchanged. You can generate a fresh post anytime in the studio."
      primary={{ href: "/studio", label: "Create a new post" }}
      secondary={{ href: "/dashboard", label: "Back to dashboard" }}
    />
  );
}
