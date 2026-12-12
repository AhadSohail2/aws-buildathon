"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  CalendarClock,
  CheckCircle2,
  Loader2,
  MoreVertical,
  Pencil,
  Send,
  Trash2,
  XCircle,
} from "lucide-react";
import { SchedulePostDialog } from "@/components/schedule-post-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

/** Post statuses, lowercased to match the API + Posts page. */
export type PostStatusKey =
  | "draft"
  | "generated"
  | "pending_approval"
  | "approved"
  | "uploaded"
  | "rejected"
  | "failed";

type ActionKey =
  | "approve"
  | "publishNow"
  | "schedule"
  | "reject"
  | "edit"
  | "delete";

interface ActionDef {
  key: ActionKey;
  label: string;
  icon: React.ReactNode;
  /** API call; omitted for client-only actions (edit). */
  request?: { path: string; method: "POST" | "DELETE" };
  /** Navigation target for client-only actions. */
  navigate?: string;
  success?: string;
  danger?: boolean;
}

interface PostActionsMenuProps {
  postId: string;
  status: PostStatusKey;
  platform: string;
  /** Called after any successful server action so the parent can refresh. */
  onChanged?: () => void;
  /** Extra classes for the trigger button. */
  className?: string;
  align?: "start" | "end";
}

/** Which actions appear, in order, for each status. */
const ACTIONS_BY_STATUS: Record<PostStatusKey, ActionKey[]> = {
  generated: ["approve", "publishNow", "schedule", "edit", "reject"],
  pending_approval: ["approve", "publishNow", "schedule", "edit", "reject"],
  approved: ["publishNow", "edit", "reject"],
  draft: ["publishNow", "schedule", "edit", "delete"],
  failed: ["publishNow", "schedule", "edit", "delete"],
  rejected: ["edit", "delete"],
  uploaded: ["edit"],
};

function buildAction(key: ActionKey, postId: string, status: PostStatusKey): ActionDef {
  switch (key) {
    case "approve":
      return {
        key,
        label: "Approve",
        icon: <CheckCircle2 />,
        request: { path: `/api/posts/${postId}/approve`, method: "POST" },
        success: "Approved — it'll publish at its scheduled time.",
      };
    case "publishNow":
      return {
        key,
        label: status === "failed" ? "Retry publish" : "Publish now",
        icon: <Send />,
        request: { path: `/api/posts/${postId}/publish-now`, method: "POST" },
        success: "Post published.",
      };
    case "schedule":
      return {
        key,
        label: "Schedule",
        icon: <CalendarClock />,
      };
    case "reject":
      return {
        key,
        label: "Reject",
        icon: <XCircle />,
        request: { path: `/api/posts/${postId}/reject`, method: "POST" },
        success: "Post rejected.",
        danger: true,
      };
    case "delete":
      return {
        key,
        label: "Delete",
        icon: <Trash2 />,
        request: { path: `/api/posts/${postId}`, method: "DELETE" },
        success: "Post deleted.",
        danger: true,
      };
    case "edit":
      return {
        key,
        label: "Edit",
        icon: <Pencil />,
        navigate: `/studio?post=${encodeURIComponent(postId)}`,
      };
  }
}

export function PostActionsMenu({
  postId,
  status,
  platform,
  onChanged,
  className,
  align = "end",
}: PostActionsMenuProps) {
  const router = useRouter();
  const [pending, setPending] = useState<ActionKey | null>(null);
  const [scheduleOpen, setScheduleOpen] = useState(false);

  const actions = ACTIONS_BY_STATUS[status]
    // Publishing is Instagram-only today; hide the action elsewhere rather than
    // surfacing a server-side "not supported" error.
    .filter(
      (key) =>
        (key !== "publishNow" && key !== "schedule") ||
        platform === "instagram"
    )
    .map((key) => buildAction(key, postId, status));

  const run = async (action: ActionDef) => {
    if (action.navigate) {
      router.push(action.navigate);
      return;
    }
    if (action.key === "schedule") {
      setScheduleOpen(true);
      return;
    }
    if (!action.request || pending) return;

    setPending(action.key);
    try {
      const res = await fetch(action.request.path, {
        method: action.request.method,
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? "Something went wrong.");
      }
      toast.success(action.success ?? "Done.");
      onChanged?.();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setPending(null);
    }
  };

  const busy = pending !== null;

  return (
    <>
    <DropdownMenu>
      <DropdownMenuTrigger
        onClick={(e) => e.stopPropagation()}
        disabled={busy}
        aria-label="Post actions"
        className={cn(
          "grid h-8 w-8 place-items-center rounded-full text-ink/60 hover:bg-cream-soft hover:text-ink transition outline-none disabled:opacity-60",
          className
        )}
      >
        {busy ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <MoreVertical className="h-4 w-4" />
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={align}
        onClick={(e) => e.stopPropagation()}
        className="w-44"
      >
        {actions.map((action, i) => {
          const prev = actions[i - 1];
          const needsSeparator = action.danger && prev && !prev.danger;
          return (
            <div key={action.key}>
              {needsSeparator && <DropdownMenuSeparator />}
              <DropdownMenuItem
                disabled={busy}
                onSelect={(e) => {
                  e.preventDefault();
                  run(action);
                }}
                className={cn(
                  "gap-2",
                  action.danger && "text-destructive focus:text-destructive"
                )}
              >
                {pending === action.key ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  action.icon
                )}
                {action.label}
              </DropdownMenuItem>
            </div>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
    <SchedulePostDialog
      open={scheduleOpen}
      postId={postId}
      onClose={() => setScheduleOpen(false)}
      onScheduled={() => onChanged?.()}
    />
    </>
  );
}
