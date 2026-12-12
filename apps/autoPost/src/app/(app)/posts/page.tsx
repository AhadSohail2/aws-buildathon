"use client";

import { FaInstagram, FaLinkedin } from "react-icons/fa";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowUpDown,
  ImageIcon,
  LayoutGrid,
  List as ListIcon,
  Loader2,
  Search,
  Sparkles,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrandMark } from "@/components/brand-mark";
import { PostActionsMenu } from "@/components/post-actions-menu";
import { UploadPostDialog } from "@/components/upload-post-dialog";
import { cn } from "@/lib/utils";
import { mediaUrl } from "@/lib/media-url";

type StatusKey =
  | "draft"
  | "generated"
  | "pending_approval"
  | "approved"
  | "uploaded"
  | "rejected"
  | "failed";

type FilterKey = "all" | StatusKey;
type SortKey = "newest" | "oldest";
type ViewMode = "grid" | "list";

interface PostDTO {
  id: string;
  imageUrl: string | null;
  caption: string;
  status: StatusKey;
  platform: string;
  source: "ai" | "manual";
  modelUsed: string | null;
  createdAt: string;
  scheduledAt: string | null;
}

interface PostsResponse {
  posts: PostDTO[];
  counts: Record<FilterKey, number>;
  total: number;
  page: number;
  hasMore: boolean;
}

const PAGE_SIZE = 20;

const TABS: { key: FilterKey; label: string }[] = [
  { key: "all", label: "All Posts" },
  { key: "draft", label: "Draft" },
  { key: "generated", label: "Generated" },
  { key: "pending_approval", label: "Pending Approval" },
  { key: "approved", label: "Approved" },
  { key: "uploaded", label: "Uploaded" },
  { key: "rejected", label: "Rejected" },
  { key: "failed", label: "Failed" },
];

const STATUS_LABEL: Record<StatusKey, string> = {
  draft: "Draft",
  generated: "Generated",
  pending_approval: "Pending approval",
  approved: "Approved",
  uploaded: "Uploaded",
  rejected: "Rejected",
  failed: "Failed",
};

const STATUS_TONE: Record<StatusKey, string> = {
  draft: "bg-muted text-muted-foreground",
  generated: "bg-ink text-cream",
  pending_approval: "bg-amber-100 text-amber-900",
  approved: "bg-sage/15 text-sage-deep",
  uploaded: "bg-sage-deep text-cream",
  rejected: "bg-destructive/15 text-destructive",
  failed: "bg-red-100 text-red-700",
};

const EMPTY_COUNTS: Record<FilterKey, number> = {
  all: 0,
  draft: 0,
  generated: 0,
  pending_approval: 0,
  approved: 0,
  uploaded: 0,
  rejected: 0,
  failed: 0,
};

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("en", {
    month: "short",
    day: "numeric",
  });
}

function formatScheduled(value: string) {
  return new Date(value).toLocaleString("en", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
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

function SourceLabel({ post }: { post: PostDTO }) {
  if (post.source === "ai") {
    return (
      <span className="inline-flex items-center gap-1">
        <Sparkles className="h-2.5 w-2.5" />
        {post.modelUsed ?? "AI"}
      </span>
    );
  }
  return <span>Manual</span>;
}

function ImagePlaceholder({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "h-full w-full grid place-items-center bg-cream-soft",
        className
      )}
    >
      <div className="relative">
        <div className="absolute inset-0 halo opacity-20" />
        <div className="relative opacity-60">
          <BrandMark label={false} />
        </div>
      </div>
    </div>
  );
}

export default function Posts() {
  const router = useRouter();

  const [filter, setFilter] = useState<FilterKey>("all");
  const [view, setView] = useState<ViewMode>("grid");
  const [sort, setSort] = useState<SortKey>("newest");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");

  const [posts, setPosts] = useState<PostDTO[]>([]);
  const [counts, setCounts] = useState<Record<FilterKey, number>>(EMPTY_COUNTS);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);

  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);

  // Bumped after a post action (approve/reject/publish/delete) to re-run the
  // primary fetch in place (no skeleton) so statuses + tab counts stay fresh.
  const [refreshKey, setRefreshKey] = useState(0);
  const refresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  // Debounce the search input (300ms). State is set inside the timeout
  // callback (async), so this never updates state synchronously in the effect.
  useEffect(() => {
    const t = setTimeout(() => {
      const next = searchInput.trim();
      if (next !== search) {
        setLoading(true);
        setSearch(next);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput, search]);

  // Primary fetch — runs whenever filter / sort / search changes.
  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const params = new URLSearchParams({
          status: filter,
          sort,
          page: "1",
          limit: String(PAGE_SIZE),
        });
        if (search) params.set("search", search);

        const res = await fetch(`/api/posts?${params.toString()}`);
        const data = (await res.json()) as PostsResponse & { error?: string };
        if (cancelled) return;
        if (!res.ok) throw new Error(data.error ?? "Failed to load posts.");

        setError(null);
        setPosts(data.posts);
        setCounts({ ...EMPTY_COUNTS, ...data.counts });
        setTotal(data.total);
        setPage(data.page);
        setHasMore(data.hasMore);
      } catch (e) {
        if (cancelled) return;
        setError((e as Error).message);
        setPosts([]);
        setTotal(0);
        setHasMore(false);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [filter, sort, search, refreshKey]);

  const selectFilter = (key: FilterKey) => {
    if (key === filter) return;
    setLoading(true);
    setFilter(key);
  };

  const toggleSort = () => {
    setLoading(true);
    setSort((s) => (s === "newest" ? "oldest" : "newest"));
  };

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const params = new URLSearchParams({
        status: filter,
        sort,
        page: String(page + 1),
        limit: String(PAGE_SIZE),
      });
      if (search) params.set("search", search);

      const res = await fetch(`/api/posts?${params.toString()}`);
      const data = (await res.json()) as PostsResponse & { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Failed to load posts.");

      setError(null);
      setPosts((prev) => [...prev, ...data.posts]);
      setCounts({ ...EMPTY_COUNTS, ...data.counts });
      setTotal(data.total);
      setPage(data.page);
      setHasMore(data.hasMore);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoadingMore(false);
    }
  };

  const openPost = useCallback(
    (id: string) => router.push(`/studio?post=${encodeURIComponent(id)}`),
    [router]
  );

  const showEmpty = !loading && posts.length === 0;

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <div className="text-sage text-xs uppercase tracking-[0.25em]">
            Posts &amp; history
          </div>
          <h1 className="mt-1 font-display text-5xl">
            Every post.
            <span className="italic font-light text-ink/50"> Every why.</span>
          </h1>
          <p className="mt-1 text-ink/60 text-sm">
            {total} of {counts.all} posts · click any card to edit.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            className="rounded-full"
            onClick={() => setUploadOpen(true)}
          >
            <Upload className="h-4 w-4" /> Upload
          </Button>
          <Button
            asChild
            className="rounded-full bg-sage-deep text-cream hover:bg-sage-deep/90"
          >
            <Link href="/studio">
              <Sparkles className="h-4 w-4" /> Generate
            </Link>
          </Button>
        </div>
      </div>

      <div className="glass rounded-3xl p-2 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink/40" />
          <input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search captions, prompts…"
            className="w-full pl-9 pr-3 h-9 bg-transparent text-sm outline-none"
          />
        </div>
        <button
          onClick={toggleSort}
          className="h-9 px-3 rounded-full bg-cream-soft text-xs flex items-center gap-2 hover:bg-cream-soft/70 transition"
        >
          <ArrowUpDown className="h-3 w-3" />
          {sort === "newest" ? "Newest first" : "Oldest first"}
        </button>
        <div className="flex bg-cream-soft rounded-full p-0.5">
          <button
            onClick={() => setView("grid")}
            aria-label="Grid view"
            className={cn(
              "h-8 w-9 grid place-items-center rounded-full transition",
              view === "grid" && "bg-background shadow-sm"
            )}
          >
            <LayoutGrid className="h-4 w-4" />
          </button>
          <button
            onClick={() => setView("list")}
            aria-label="List view"
            className={cn(
              "h-8 w-9 grid place-items-center rounded-full transition",
              view === "list" && "bg-background shadow-sm"
            )}
          >
            <ListIcon className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1 scrollbar-none">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => selectFilter(t.key)}
            className={cn(
              "h-8 px-3.5 rounded-full text-xs whitespace-nowrap transition inline-flex items-center gap-1.5 shrink-0",
              filter === t.key
                ? "bg-sage-deep text-cream"
                : "bg-cream-soft text-ink/70 hover:bg-cream-soft/70"
            )}
          >
            {t.label}
            <span
              className={cn(
                "text-[10px] px-1.5 rounded-full",
                filter === t.key ? "bg-cream/20" : "bg-background"
              )}
            >
              {counts[t.key] ?? 0}
            </span>
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-2xl border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {loading ? (
        <PostsSkeleton view={view} />
      ) : showEmpty ? (
        <EmptyState
          filter={filter}
          search={search}
          onClearSearch={() => {
            setSearchInput("");
            if (search) {
              setLoading(true);
              setSearch("");
            }
          }}
          onViewAll={() => selectFilter("all")}
        />
      ) : view === "grid" ? (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
          {posts.map((p, i) => (
            <motion.div
              key={p.id}
              role="button"
              tabIndex={0}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: Math.min(i, 12) * 0.02 }}
              whileHover={{ y: -4 }}
              onClick={() => openPost(p.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  openPost(p.id);
                }
              }}
              className="group text-left rounded-2xl bg-background border border-border/60 overflow-hidden hover:shadow-lg hover:border-sage/40 transition-all cursor-pointer"
            >
              <div className="relative aspect-square overflow-hidden">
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
                  className="absolute top-2 left-2 h-6 w-6 rounded-md backdrop-blur"
                />
                <span
                  className={cn(
                    "absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] backdrop-blur",
                    STATUS_TONE[p.status]
                  )}
                >
                  {STATUS_LABEL[p.status]}
                </span>
              </div>
              <div className="p-3">
                <p className="text-xs text-ink/85 line-clamp-2 leading-snug min-h-[2.5rem]">
                  {p.caption || (
                    <em className="text-ink/40">Empty draft</em>
                  )}
                </p>
                <div className="mt-2 flex items-center justify-between text-[10px] text-ink/45">
                  <SourceLabel post={p} />
                  <div className="flex items-center gap-1">
                    {p.status === "approved" && p.scheduledAt ? (
                      <span title="Scheduled publish">
                        {formatScheduled(p.scheduledAt)}
                      </span>
                    ) : (
                      <span>{formatDate(p.createdAt)}</span>
                    )}
                    <PostActionsMenu
                      postId={p.id}
                      status={p.status}
                      platform={p.platform}
                      onChanged={refresh}
                      className="h-7 w-7 -mr-1"
                    />
                  </div>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      ) : (
        <div className="glass rounded-3xl divide-y divide-border/40 overflow-hidden">
          {posts.map((p) => (
            <div
              key={p.id}
              onClick={() => openPost(p.id)}
              className="grid grid-cols-[48px_1fr_auto] sm:grid-cols-[48px_24px_1fr_auto_auto_auto] gap-4 items-center p-3 hover:bg-cream-soft/60 transition cursor-pointer"
            >
              <div className="relative h-12 w-12 rounded-lg overflow-hidden shrink-0">
                {p.imageUrl ? (
                  <img
                    src={mediaUrl(p.imageUrl)}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <ImagePlaceholder />
                )}
              </div>
              <PlatformIcon
                platform={p.platform}
                className="hidden sm:grid h-6 w-6 rounded-md"
              />
              <div className="min-w-0">
                <p className="text-sm text-ink/90 truncate">
                  {p.caption || <em className="text-ink/40">Empty draft</em>}
                </p>
                <div className="mt-0.5 text-[11px] text-ink/50 truncate inline-flex items-center gap-1">
                  <SourceLabel post={p} /> ·{" "}
                  {p.status === "approved" && p.scheduledAt
                    ? formatScheduled(p.scheduledAt)
                    : formatDate(p.createdAt)}
                </div>
              </div>
              <span
                className={cn(
                  "px-2.5 py-1 rounded-full text-[11px] whitespace-nowrap",
                  STATUS_TONE[p.status]
                )}
              >
                {STATUS_LABEL[p.status]}
              </span>
              <span className="hidden sm:block text-xs text-ink/40">
                {formatDate(p.createdAt)}
              </span>
              <PostActionsMenu
                postId={p.id}
                status={p.status}
                platform={p.platform}
                onChanged={refresh}
              />
            </div>
          ))}
        </div>
      )}

      {!loading && hasMore && (
        <div className="flex justify-center pt-2">
          <Button
            variant="outline"
            className="rounded-full"
            onClick={loadMore}
            disabled={loadingMore}
          >
            {loadingMore ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : null}
            {loadingMore ? "Loading…" : "Load more"}
          </Button>
        </div>
      )}

      <UploadPostDialog
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onSaved={refresh}
      />
    </div>
  );
}

function PostsSkeleton({ view }: { view: ViewMode }) {
  if (view === "list") {
    return (
      <div className="glass rounded-3xl divide-y divide-border/40 overflow-hidden">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex items-center gap-4 p-3">
            <div className="h-12 w-12 rounded-lg bg-cream-soft animate-pulse" />
            <div className="flex-1 space-y-2">
              <div className="h-3 w-2/3 rounded bg-cream-soft animate-pulse" />
              <div className="h-2.5 w-1/3 rounded bg-cream-soft animate-pulse" />
            </div>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
      {Array.from({ length: 8 }).map((_, i) => (
        <div
          key={i}
          className="rounded-2xl bg-background border border-border/60 overflow-hidden"
        >
          <div className="aspect-square bg-cream-soft animate-pulse" />
          <div className="p-3 space-y-2">
            <div className="h-3 w-full rounded bg-cream-soft animate-pulse" />
            <div className="h-3 w-2/3 rounded bg-cream-soft animate-pulse" />
          </div>
        </div>
      ))}
    </div>
  );
}

function EmptyState({
  filter,
  search,
  onClearSearch,
  onViewAll,
}: {
  filter: FilterKey;
  search: string;
  onClearSearch: () => void;
  onViewAll: () => void;
}) {
  let title: string;
  let subtitle: React.ReactNode = null;

  if (search) {
    title = `No posts match “${search}”`;
    subtitle = (
      <button
        onClick={onClearSearch}
        className="text-sage-deep hover:underline"
      >
        Clear search
      </button>
    );
  } else if (filter !== "all") {
    title = `No ${STATUS_LABEL[filter].toLowerCase()} posts`;
    subtitle = (
      <button onClick={onViewAll} className="text-sage-deep hover:underline">
        View all posts
      </button>
    );
  } else {
    title = "No posts yet";
    subtitle = (
      <span className="text-ink/50">
        Generate with AI Studio or upload your own image
      </span>
    );
  }

  return (
    <div className="rounded-3xl border border-dashed border-border/70 bg-cream-soft/40 py-20 px-6 grid place-items-center text-center">
      <div className="h-14 w-14 rounded-2xl bg-cream-soft grid place-items-center text-ink/30 mb-4">
        <ImageIcon className="h-6 w-6" />
      </div>
      <div className="font-display text-2xl">{title}</div>
      <div className="mt-1 text-sm">{subtitle}</div>
      {!search && filter === "all" && (
        <Button
          asChild
          className="mt-5 rounded-full bg-sage-deep text-cream hover:bg-sage-deep/90"
        >
          <Link href="/studio">
            <Sparkles className="h-4 w-4" /> Generate a post
          </Link>
        </Button>
      )}
    </div>
  );
}
