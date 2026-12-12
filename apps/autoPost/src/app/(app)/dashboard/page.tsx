"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { FaInstagram, FaLinkedin } from "react-icons/fa";
import {
  ArrowRight,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  Clock,
  Flame,
  Inbox,
  Loader2,
  Plus,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { BrandMark } from "@/components/brand-mark";
import {
  PostActionsMenu,
  type PostStatusKey,
} from "@/components/post-actions-menu";
import { cn } from "@/lib/utils";
import { mediaUrl } from "@/lib/media-url";

interface NextPostDTO {
  at: string;
  platform: string;
  label: string | null;
}

interface SpotlightPost {
  id: string;
  platform: string;
  status: PostStatusKey;
  imageUrl: string | null;
  caption: string;
  scheduledFor: string | null;
}

interface AccountDTO {
  id: string;
  platform: string;
  username: string | null;
  displayName: string | null;
  profileImage: string | null;
  accountState: string;
}

interface UpcomingItem {
  id: string;
  topic: string | null;
  goal: string | null;
  platform: string;
  scheduledDate: string | null;
  status: string;
}

interface ActivityItem {
  id: string;
  text: string;
  at: string;
}

interface DashboardData {
  user: { name: string | null };
  metrics: {
    streak: number;
    longestStreak: number;
    nextPost: NextPostDTO | null;
    lastPostAt: string | null;
    postedThisWeek: number;
  };
  spotlight: SpotlightPost[];
  accounts: AccountDTO[];
  upcoming: UpcomingItem[];
  activity: ActivityItem[];
}

const STATUS_LABEL: Record<PostStatusKey, string> = {
  draft: "Draft",
  generated: "Generated",
  pending_approval: "Pending approval",
  approved: "Approved",
  uploaded: "Uploaded",
  rejected: "Rejected",
  failed: "Failed",
};

const STATUS_TONE: Record<PostStatusKey, string> = {
  draft: "bg-muted text-muted-foreground",
  generated: "bg-ink text-cream",
  pending_approval: "bg-amber-100 text-amber-900",
  approved: "bg-sage/15 text-sage-deep",
  uploaded: "bg-sage-deep text-cream",
  rejected: "bg-destructive/15 text-destructive",
  failed: "bg-red-100 text-red-700",
};

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

function todayLabel(): string {
  return new Date().toLocaleDateString("en", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

function timeAgo(iso: string): string {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(iso).toLocaleDateString("en", {
    month: "short",
    day: "numeric",
  });
}

function timeUntil(iso: string): string {
  const diff = new Date(iso).getTime() - Date.now();
  if (diff <= 0) return "Due now";
  const m = Math.floor(diff / 60000);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ${m % 60}m`;
  const d = Math.floor(h / 24);
  if (d === 1) return "Tomorrow";
  return `${d}d`;
}

function platformName(platform: string): string {
  return platform === "linkedin" ? "LinkedIn" : "Instagram";
}

function PlatformIcon({
  platform,
  className,
}: {
  platform: string;
  className?: string;
}) {
  const isLinkedIn = platform === "linkedin";
  return (
    <span
      className={cn(
        "grid place-items-center text-white",
        isLinkedIn
          ? "bg-blue-600"
          : "bg-gradient-to-br from-pink-500 to-orange-500",
        className
      )}
    >
      {isLinkedIn ? (
        <FaLinkedin className="h-1/2 w-1/2" />
      ) : (
        <FaInstagram className="h-1/2 w-1/2" />
      )}
    </span>
  );
}

function ImagePlaceholder() {
  return (
    <div className="h-full w-full grid place-items-center bg-cream-soft">
      <div className="relative opacity-60">
        <div className="absolute inset-0 halo opacity-20" />
        <BrandMark label={false} />
      </div>
    </div>
  );
}

export default function Dashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [approvingId, setApprovingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard");
      const text = await res.text();
      let json: DashboardData & { error?: string };
      try {
        json = (text ? JSON.parse(text) : {}) as DashboardData & { error?: string };
      } catch {
        throw new Error("Dashboard is unavailable right now. Try again in a moment.");
      }
      if (!res.ok) throw new Error(json.error ?? "Failed to load dashboard.");
      setError(null);
      setData(json);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const approve = async (id: string) => {
    setApprovingId(id);
    try {
      const res = await fetch(`/api/posts/${id}/approve`, { method: "POST" });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Something went wrong.");
      toast.success("Approved — it'll publish at its scheduled time.");
      await load();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setApprovingId(null);
    }
  };

  if (loading) return <DashboardSkeleton />;

  if (error || !data) {
    return (
      <div className="rounded-3xl border border-destructive/20 bg-destructive/5 px-6 py-16 text-center">
        <div className="font-display text-2xl">Couldn&apos;t load your dashboard</div>
        <p className="mt-1 text-sm text-ink/60">{error}</p>
        <Button
          onClick={() => {
            setLoading(true);
            load();
          }}
          className="mt-5 rounded-pill bg-ink text-paper hover:bg-ink-2"
        >
          Try again
        </Button>
      </div>
    );
  }

  const { user, metrics, spotlight, accounts, upcoming, activity } = data;
  const firstName = user.name?.split(" ")[0] ?? "there";

  return (
    <div className="space-y-6">
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="flex flex-wrap items-end justify-between gap-4"
      >
        <div>
          <div className="text-sage text-xs uppercase tracking-[0.25em]">
            {todayLabel()}
          </div>
          <h1 className="mt-1 font-display text-4xl lg:text-5xl">
            {greeting()}, {firstName}.
          </h1>
          <p className="mt-1 text-ink/60 text-sm">
            {metrics.streak > 0
              ? `You're on a ${metrics.streak}-day streak. Keep the momentum going.`
              : "Let's get your next post out the door."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            asChild
            className="rounded-pill bg-ink text-paper hover:bg-ink-2"
          >
            <Link href="/studio">
              <Sparkles className="h-4 w-4" /> Open studio
            </Link>
          </Button>
          <Button asChild variant="outline" className="rounded-full">
            <Link href="/posts">
              <Plus className="h-4 w-4" /> Review posts
            </Link>
          </Button>
        </div>
      </motion.section>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MetricCard
          icon={<Flame className="h-4 w-4" />}
          label="Streak"
          value={metrics.streak > 0 ? `${metrics.streak}d` : "—"}
          sub={
            metrics.longestStreak > 0
              ? `Best ${metrics.longestStreak}d`
              : "Post to start one"
          }
        />
        <MetricCard
          icon={<CalendarClock className="h-4 w-4" />}
          label="Next post"
          value={metrics.nextPost ? timeUntil(metrics.nextPost.at) : "—"}
          sub={
            metrics.nextPost
              ? `${platformName(metrics.nextPost.platform)}${
                  metrics.nextPost.label ? ` · ${metrics.nextPost.label}` : ""
                }`
              : "Nothing scheduled"
          }
        />
        <MetricCard
          icon={<CheckCircle2 className="h-4 w-4" />}
          label="Last post"
          value={metrics.lastPostAt ? timeAgo(metrics.lastPostAt) : "—"}
          sub={metrics.lastPostAt ? "last published" : "No posts yet"}
        />
        <MetricCard
          icon={<BarChart3 className="h-4 w-4" />}
          label="This week"
          value={String(metrics.postedThisWeek)}
          sub="posts published"
        />
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-4">
          <section className="rounded-3xl p-6 bg-cream-soft border border-sage/15">
            <div className="flex items-center justify-between mb-5">
              <div>
                <div className="font-display text-2xl">Needs your attention</div>
                <div className="text-xs text-ink/50">
                  {spotlight.length > 0
                    ? "Review, approve, or publish your latest posts"
                    : "You're all caught up"}
                </div>
              </div>
              <Link
                href="/posts"
                className="text-sm text-sage-deep hover:underline inline-flex items-center gap-1"
              >
                View all <ArrowRight className="h-3 w-3" />
              </Link>
            </div>

            {spotlight.length === 0 ? (
              <EmptyBlock
                icon={<Inbox className="h-6 w-6" />}
                title="Nothing waiting"
                action={
                  <Link href="/studio" className="text-sage-deep hover:underline">
                    Generate a post
                  </Link>
                }
              />
            ) : (
              <div className="grid sm:grid-cols-2 gap-3">
                {spotlight.map((p) => {
                  const canApprove =
                    p.status === "generated" ||
                    p.status === "pending_approval";
                  return (
                    <div
                      key={p.id}
                      className="group relative overflow-hidden rounded-2xl bg-background border border-border/60 flex flex-col"
                    >
                      <div className="relative aspect-[16/10] overflow-hidden">
                        {p.imageUrl ? (
                          <img
                            src={mediaUrl(p.imageUrl)}
                            alt=""
                            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                          />
                        ) : (
                          <ImagePlaceholder />
                        )}
                        <PlatformIcon
                          platform={p.platform}
                          className="absolute top-3 left-3 h-7 w-7 rounded-md backdrop-blur"
                        />
                        <span
                          className={cn(
                            "absolute top-3 right-3 px-2 py-0.5 rounded-full text-[10px] backdrop-blur",
                            STATUS_TONE[p.status]
                          )}
                        >
                          {STATUS_LABEL[p.status]}
                        </span>
                      </div>
                      <div className="p-4 flex-1 flex flex-col">
                        <p className="text-sm text-ink/90 line-clamp-2 min-h-[2.5rem]">
                          {p.caption || (
                            <em className="text-ink/40">Empty draft</em>
                          )}
                        </p>
                        {p.scheduledFor && (
                          <div className="mt-2 text-[11px] text-ink/50 flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {p.status === "approved"
                              ? `Publishes in ${timeUntil(p.scheduledFor)}`
                              : `Scheduled ${timeUntil(p.scheduledFor)}`}
                          </div>
                        )}
                        <div className="mt-3 flex items-center gap-2">
                          {canApprove ? (
                            <Button
                              size="sm"
                              onClick={() => approve(p.id)}
                              disabled={approvingId === p.id}
                              className="flex-1 bg-ink text-paper hover:bg-ink-2 h-8"
                            >
                              {approvingId === p.id ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <CheckCircle2 className="h-4 w-4" />
                              )}
                              Approve
                            </Button>
                          ) : (
                            <Button
                              asChild
                              size="sm"
                              variant="outline"
                              className="flex-1 h-8"
                            >
                              <Link href={`/studio?post=${p.id}`}>Edit</Link>
                            </Button>
                          )}
                          <PostActionsMenu
                            postId={p.id}
                            status={p.status}
                            platform={p.platform}
                            onChanged={load}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="glass rounded-3xl p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="font-display text-xl">Upcoming content plan</div>
              <Link
                href="/planner"
                className="text-sm text-sage-deep hover:underline inline-flex items-center gap-1"
              >
                Open planner <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            {upcoming.length === 0 ? (
              <EmptyBlock
                icon={<CalendarClock className="h-6 w-6" />}
                title="No plan yet"
                action={
                  <Link
                    href="/planner"
                    className="text-sage-deep hover:underline"
                  >
                    Generate a content plan
                  </Link>
                }
              />
            ) : (
              <div className="space-y-1">
                {upcoming.map((item) => (
                  <Link
                    key={item.id}
                    href="/planner"
                    className="grid grid-cols-[56px_1fr_auto] gap-4 items-center py-3 border-b border-border/40 last:border-0 hover:bg-cream-soft/50 rounded-xl px-2 -mx-2 transition"
                  >
                    <div className="text-center rounded-xl bg-cream-soft py-2">
                      <div className="font-display text-xl text-sage-deep leading-none">
                        {item.scheduledDate
                          ? new Date(item.scheduledDate).getUTCDate()
                          : "–"}
                      </div>
                      <div className="text-[10px] text-ink/50 uppercase mt-1">
                        {item.scheduledDate
                          ? new Date(item.scheduledDate).toLocaleDateString(
                              "en",
                              { month: "short", timeZone: "UTC" }
                            )
                          : ""}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="font-medium text-sm truncate">
                        {item.topic ?? "Untitled idea"}
                      </div>
                      <div className="text-xs text-ink/50 mt-0.5 capitalize">
                        {[item.goal, platformName(item.platform)]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                    </div>
                    <PlatformIcon
                      platform={item.platform}
                      className="h-7 w-7 rounded-md"
                    />
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="space-y-4">
          <section className="rounded-3xl p-6 bg-background border border-border/60">
            <div className="flex items-center justify-between mb-4">
              <div className="font-display text-xl">Connected</div>
              <Link
                href="/settings"
                className="text-xs text-sage-deep hover:underline"
              >
                Manage
              </Link>
            </div>
            {accounts.length === 0 ? (
              <EmptyBlock
                icon={<Plus className="h-6 w-6" />}
                title="No accounts yet"
                action={
                  <Link
                    href="/settings"
                    className="text-sage-deep hover:underline"
                  >
                    Connect an account
                  </Link>
                }
              />
            ) : (
              <div className="space-y-2">
                {accounts.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center gap-3 p-2 rounded-xl hover:bg-cream-soft transition"
                  >
                    {a.profileImage ? (
                      <img
                        src={a.profileImage}
                        alt=""
                        className="h-9 w-9 rounded-lg object-cover"
                      />
                    ) : (
                      <PlatformIcon
                        platform={a.platform}
                        className="h-9 w-9 rounded-lg"
                      />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium truncate">
                        {a.username ?? a.displayName ?? platformName(a.platform)}
                      </div>
                      <div className="text-[11px] text-ink/50 capitalize">
                        {platformName(a.platform)}
                      </div>
                    </div>
                    <AccountStatusDot state={a.accountState} />
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="glass rounded-3xl p-6">
            <div className="font-display text-xl mb-4">Recent activity</div>
            {activity.length === 0 ? (
              <p className="text-sm text-ink/50">
                Nothing here yet — your activity will show up as you create and
                publish posts.
              </p>
            ) : (
              <ol className="relative space-y-4 border-l border-sage/30 pl-5">
                {activity.map((a) => (
                  <li key={a.id} className="relative">
                    <span className="absolute -left-[26px] top-1 h-3 w-3 rounded-full bg-sage-deep ring-4 ring-cream-soft" />
                    <div className="text-sm text-ink/85 leading-snug">
                      {a.text}
                    </div>
                    <div className="text-[11px] text-ink/40 mt-0.5">
                      {timeAgo(a.at)}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function MetricCard({
  icon,
  label,
  value,
  sub,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub: string;
}) {
  return (
    <div className="rounded-2xl bg-background border border-border/60 p-4">
      <div className="flex items-center justify-between text-ink/50 text-[11px] uppercase tracking-wider">
        <span>{label}</span>
        <span className="grid h-7 w-7 place-items-center rounded-lg bg-cream-soft text-sage-deep">
          {icon}
        </span>
      </div>
      <div className="mt-2 font-display text-3xl leading-none">{value}</div>
      <div className="mt-1 text-[11px] text-ink/50 truncate">{sub}</div>
    </div>
  );
}

function AccountStatusDot({ state }: { state: string }) {
  if (state === "active") {
    return <span className="h-2 w-2 rounded-full bg-sage-deep" title="Active" />;
  }
  if (state === "token_expired") {
    return (
      <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
        Reconnect
      </span>
    );
  }
  return (
    <span className="text-[10px] px-2 py-0.5 rounded-full bg-destructive/15 text-destructive capitalize">
      {state.replace("_", " ")}
    </span>
  );
}

function EmptyBlock({
  icon,
  title,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-border/70 bg-cream-soft/40 py-10 px-6 grid place-items-center text-center">
      <div className="h-12 w-12 rounded-2xl bg-cream-soft grid place-items-center text-ink/30 mb-3">
        {icon}
      </div>
      <div className="font-medium text-sm">{title}</div>
      {action && <div className="mt-1 text-sm">{action}</div>}
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="h-3 w-40 rounded bg-cream-soft animate-pulse" />
        <div className="h-10 w-72 rounded bg-cream-soft animate-pulse" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="rounded-2xl bg-background border border-border/60 p-4 h-24 animate-pulse"
          />
        ))}
      </div>
      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-4">
          <div className="rounded-3xl bg-cream-soft border border-sage/15 h-72 animate-pulse" />
          <div className="rounded-3xl bg-cream-soft border border-sage/15 h-56 animate-pulse" />
        </div>
        <div className="space-y-4">
          <div className="rounded-3xl bg-cream-soft border border-border/60 h-48 animate-pulse" />
          <div className="rounded-3xl bg-cream-soft border border-border/60 h-56 animate-pulse" />
        </div>
      </div>
    </div>
  );
}
