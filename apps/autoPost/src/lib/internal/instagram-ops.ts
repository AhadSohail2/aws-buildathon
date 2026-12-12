import { prisma } from "@crackastore/db";
import { db } from "@/lib/db";
import { generatePost, PostGenerationError } from "@/lib/ai/generate-post";
import { publishGeneratedPost } from "@/lib/agent/publish-post";
import {
  createProductPost,
  ProductPostError,
} from "@/lib/products/create-post";
import type { Product } from "@/lib/products/types";

type GeneratedPostRow = {
  id: string;
  status: string;
  imageUrl: string | null;
  caption: string | null;
  hashtags: unknown;
  cta: string | null;
  title: string | null;
  platformPostId: string | null;
};

export type InstagramConnectionReason =
  | "not_linked"
  | "token_expired"
  | "disconnected";

export type InstagramConnectionResult =
  | {
      connected: true;
      accountId: string;
      username: string | null;
    }
  | {
      connected: false;
      reason: InstagramConnectionReason;
      accountId?: string;
      username?: string | null;
    };

/** Upsert the Social Sync user row so FKs on GeneratedPost / ConnectedAccount work. */
export async function ensureSocialUser(userId: string): Promise<void> {
  const existing = await db.user.findUnique({
    where: { id: userId },
    select: { id: true },
  });
  if (existing) return;

  const platformUser = await prisma().user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      name: true,
      emailVerified: true,
      image: true,
    },
  });

  await db.user.upsert({
    where: { id: userId },
    create: {
      id: userId,
      email: platformUser?.email ?? null,
      name: platformUser?.name ?? null,
      emailVerified: platformUser?.emailVerified ?? null,
      image: platformUser?.image ?? null,
    },
    update: {},
  });
}

export async function getInstagramConnection(
  userId: string,
): Promise<InstagramConnectionResult> {
  const account = await db.connectedAccount.findFirst({
    where: { userId, platform: "INSTAGRAM" },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      username: true,
      isConnected: true,
      accountState: true,
    },
  });

  if (!account) {
    return { connected: false, reason: "not_linked" };
  }

  if (account.accountState === "TOKEN_EXPIRED") {
    return {
      connected: false,
      reason: "token_expired",
      accountId: account.id,
      username: account.username,
    };
  }

  if (
    !account.isConnected ||
    account.accountState === "DISCONNECTED" ||
    account.accountState === "ERROR"
  ) {
    return {
      connected: false,
      reason: "disconnected",
      accountId: account.id,
      username: account.username,
    };
  }

  if (account.accountState !== "ACTIVE") {
    return {
      connected: false,
      reason: "disconnected",
      accountId: account.id,
      username: account.username,
    };
  }

  return {
    connected: true,
    accountId: account.id,
    username: account.username,
  };
}

export function parseProductPayload(raw: unknown): Product | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const p = raw as Record<string, unknown>;
  const id = typeof p.id === "string" ? p.id.trim() : "";
  const name = typeof p.name === "string" ? p.name.trim() : "";
  const imageUrl = typeof p.imageUrl === "string" ? p.imageUrl.trim() : "";
  const price = typeof p.price === "number" ? p.price : Number.NaN;
  if (!id || !name || !imageUrl || !Number.isFinite(price) || price < 0) {
    return null;
  }
  if (!/^https?:\/\//i.test(imageUrl)) return null;

  const currency =
    typeof p.currency === "string" && p.currency.trim()
      ? p.currency.trim()
      : "PKR";

  return {
    id,
    name,
    price,
    currency,
    imageUrl,
    description:
      typeof p.description === "string" ? p.description.trim() || undefined : undefined,
    category:
      typeof p.category === "string" ? p.category.trim() || undefined : undefined,
    compareAtPrice:
      typeof p.compareAtPrice === "number" && Number.isFinite(p.compareAtPrice)
        ? p.compareAtPrice
        : undefined,
  };
}

function readHashtags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((t): t is string => typeof t === "string");
}

export function serializeGeneratedPost(post: GeneratedPostRow) {
  return {
    postId: post.id,
    status: post.status,
    imageUrl: post.imageUrl,
    caption: post.caption,
    hashtags: readHashtags(post.hashtags),
    cta: post.cta,
    title: post.title,
    platformPostId: post.platformPostId,
  };
}

export async function draftProductPost(userId: string, product: Product) {
  await ensureSocialUser(userId);
  const connection = await getInstagramConnection(userId);
  if (!connection.connected) {
    throw new ProductPostError(
      connection.reason === "token_expired"
        ? "Instagram token expired. Reconnect in Social Sync."
        : "Instagram is not linked.",
      400,
    );
  }
  return createProductPost(userId, product);
}

export async function draftTopicPost(userId: string, topic?: string) {
  await ensureSocialUser(userId);
  const connection = await getInstagramConnection(userId);
  if (!connection.connected) {
    throw new ProductPostError(
      connection.reason === "token_expired"
        ? "Instagram token expired. Reconnect in Social Sync."
        : "Instagram is not linked.",
      400,
    );
  }

  try {
    return await generatePost({
      userId,
      accountId: connection.accountId,
      generationReason: "MANUAL_GENERATION",
      topic: topic?.trim() || undefined,
    });
  } catch (err) {
    if (err instanceof PostGenerationError) throw err;
    throw new PostGenerationError((err as Error).message, null, err);
  }
}

const PUBLISHABLE_FOR_WHATSAPP = new Set([
  "DRAFT",
  "GENERATED",
  "PENDING_APPROVAL",
  "FAILED",
]);

export async function publishOwnedPost(userId: string, postId: string) {
  const post = await db.generatedPost.findFirst({
    where: { id: postId, userId },
    select: { id: true, status: true },
  });
  if (!post) {
    return {
      ok: false as const,
      error: "Post not found.",
      status: 404 as const,
    };
  }
  if (!PUBLISHABLE_FOR_WHATSAPP.has(post.status)) {
    return {
      ok: false as const,
      error: `Post is ${post.status} and cannot be published.`,
      status: 400 as const,
    };
  }

  // Close any open approval tokens so a timer cannot also publish.
  await db.approvalToken.updateMany({
    where: { postId, usedAt: null },
    data: { usedAt: new Date(), actionTaken: "APPROVED" },
  });

  if (post.status !== "PENDING_APPROVAL" && post.status !== "APPROVED") {
    await db.generatedPost.update({
      where: { id: postId },
      data: { status: "PENDING_APPROVAL" },
    });
  }

  const outcome = await publishGeneratedPost(postId);
  if (!outcome.ok) {
    return {
      ok: false as const,
      error: outcome.error,
      status: 502 as const,
      post: outcome.post ? serializeGeneratedPost(outcome.post) : null,
    };
  }

  return {
    ok: true as const,
    platformPostId: outcome.platformPostId,
    post: serializeGeneratedPost(outcome.post),
  };
}

export async function rejectOwnedPost(userId: string, postId: string) {
  const post = await db.generatedPost.findFirst({
    where: { id: postId, userId },
    select: { id: true, status: true },
  });
  if (!post) {
    return { ok: false as const, error: "Post not found.", status: 404 as const };
  }
  if (post.status === "UPLOADED" || post.status === "DELETED") {
    return {
      ok: false as const,
      error: "This post can no longer be rejected.",
      status: 400 as const,
    };
  }

  await db.approvalToken.updateMany({
    where: { postId, usedAt: null },
    data: { usedAt: new Date(), actionTaken: "REJECTED" },
  });

  const updated = await db.generatedPost.update({
    where: { id: postId },
    data: { status: "REJECTED" },
  });

  return { ok: true as const, post: serializeGeneratedPost(updated) };
}
