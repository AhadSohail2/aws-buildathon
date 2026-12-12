import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Prisma, PostStatus } from "@prisma/client";

/**
 * GET /api/posts
 * Paginated, searchable, filterable list of the signed-in user's posts for the
 * Posts & History page.
 *
 * Query params:
 *   status  draft|generated|pending_approval|approved|uploaded|rejected|failed|all
 *   search  free text matched against caption / image prompt / title
 *   sort    newest|oldest         (default newest)
 *   page    1-based page number   (default 1)
 *   limit   page size             (default 20, max 50)
 *
 * Response: { posts, counts, total, page, hasMore }
 *  - `counts` is ALWAYS the full per-status breakdown (ignores search + status
 *    filter) so the tab badges stay accurate.
 *  - `total` is the count matching the current status + search filter.
 */

const STATUS_PARAM_TO_ENUM: Record<string, PostStatus> = {
  draft: "DRAFT",
  generated: "GENERATED",
  pending_approval: "PENDING_APPROVAL",
  approved: "APPROVED",
  uploaded: "UPLOADED",
  rejected: "REJECTED",
  failed: "FAILED",
};

const COUNT_KEYS = [
  "draft",
  "generated",
  "pending_approval",
  "approved",
  "uploaded",
  "rejected",
  "failed",
] as const;

function toPlatform(platform: string): string {
  return platform.toLowerCase();
}

function toStatus(status: PostStatus): string {
  return status.toLowerCase();
}

export async function GET(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  const statusParam = (url.searchParams.get("status") ?? "all").toLowerCase();
  const search = url.searchParams.get("search")?.trim() ?? "";
  const sort = url.searchParams.get("sort") === "oldest" ? "asc" : "desc";

  const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
  const limit = Math.min(
    50,
    Math.max(1, Number(url.searchParams.get("limit")) || 20)
  );

  // Base scope: this user's posts, never show soft-deleted ones.
  const baseWhere: Prisma.GeneratedPostWhereInput = {
    userId: session.user.id,
    status: { not: "DELETED" },
  };

  // Filtered scope (status + search) used for the returned page + `total`.
  const filteredWhere: Prisma.GeneratedPostWhereInput = { ...baseWhere };

  if (statusParam !== "all") {
    const enumStatus = STATUS_PARAM_TO_ENUM[statusParam];
    if (!enumStatus) {
      return NextResponse.json(
        { error: "Invalid status filter." },
        { status: 400 }
      );
    }
    filteredWhere.status = enumStatus;
  }

  if (search) {
    filteredWhere.OR = [
      { caption: { contains: search, mode: "insensitive" } },
      { imagePrompt: { contains: search, mode: "insensitive" } },
      { title: { contains: search, mode: "insensitive" } },
    ];
  }

  const [rows, total, grouped] = await Promise.all([
    db.generatedPost.findMany({
      where: filteredWhere,
      orderBy: { createdAt: sort },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        account: { select: { platform: true } },
        metadata: { select: { model: true, provider: true } },
      },
    }),
    db.generatedPost.count({ where: filteredWhere }),
    db.generatedPost.groupBy({
      by: ["status"],
      where: baseWhere,
      _count: { _all: true },
    }),
  ]);

  // Build the full counts object (every tab starts at 0).
  const counts: Record<string, number> = { all: 0 };
  for (const key of COUNT_KEYS) counts[key] = 0;
  for (const g of grouped) {
    const key = toStatus(g.status);
    if (key in counts) {
      counts[key] = g._count._all;
      counts.all += g._count._all;
    }
  }

  const posts = rows.map((p) => ({
    id: p.id,
    imageUrl: p.imageUrl,
    caption: p.caption ?? "",
    status: toStatus(p.status),
    platform: toPlatform(p.account.platform),
    source: p.source.toLowerCase(),
    modelUsed: p.source === "AI" ? p.metadata?.model ?? null : null,
    createdAt: p.createdAt,
    scheduledAt: p.scheduledFor,
  }));

  return NextResponse.json({
    posts,
    counts,
    total,
    page,
    hasMore: page * limit < total,
  });
}
