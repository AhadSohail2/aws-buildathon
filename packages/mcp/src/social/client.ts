/**
 * HTTP client for Social Sync internal Instagram routes.
 * The worker/MCP package must not import Social Sync's Prisma client.
 */

function socialBaseUrl(): string {
  return (process.env.SOCIAL_APP_URL || "http://localhost:3003").replace(/\/$/, "");
}

function internalSecret(): string {
  const secret = process.env.INTERNAL_API_SECRET?.trim();
  if (!secret) {
    throw new Error("INTERNAL_API_SECRET is not set");
  }
  return secret;
}

async function socialPost<T>(
  path: string,
  body: Record<string, unknown>,
): Promise<{ status: number; ok: boolean; data: T }> {
  const res = await fetch(`${socialBaseUrl()}${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-internal-secret": internalSecret(),
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });

  let data = {} as T;
  try {
    data = (await res.json()) as T;
  } catch {
    // leave empty
  }
  return { status: res.status, ok: res.ok, data };
}

export type SocialConnectionResponse =
  | { connected: true; accountId: string; username: string | null }
  | {
      connected: false;
      reason: "not_linked" | "token_expired" | "disconnected";
      accountId?: string;
      username?: string | null;
    };

export type SocialDraftProduct = {
  id: string;
  name: string;
  price: number;
  currency: string;
  imageUrl: string;
  description?: string;
  category?: string;
  compareAtPrice?: number;
};

export type SocialPostPayload = {
  postId: string;
  status: string;
  imageUrl: string | null;
  caption: string | null;
  hashtags: string[];
  cta: string | null;
  title: string | null;
  platformPostId?: string | null;
};

export async function fetchInstagramConnection(userId: string) {
  return socialPost<SocialConnectionResponse & { error?: string }>(
    "/api/internal/instagram/connection",
    { userId },
  );
}

export async function createInstagramProductDraft(
  userId: string,
  product: SocialDraftProduct,
) {
  return socialPost<{ ok?: boolean; error?: string } & Partial<SocialPostPayload>>(
    "/api/internal/instagram/draft",
    { userId, product },
  );
}

export async function createInstagramTopicDraft(userId: string, topic?: string) {
  return socialPost<
    { ok?: boolean; error?: string; topic?: string; warning?: string } & Partial<SocialPostPayload>
  >("/api/internal/instagram/draft-topic", {
    userId,
    ...(topic ? { topic } : {}),
  });
}

export async function publishInstagramPost(userId: string, postId: string) {
  return socialPost<{
    ok?: boolean;
    error?: string;
    platformPostId?: string;
    post?: SocialPostPayload | null;
  }>("/api/internal/instagram/publish", { userId, postId });
}

export async function rejectInstagramPost(userId: string, postId: string) {
  return socialPost<{
    ok?: boolean;
    error?: string;
    post?: SocialPostPayload | null;
  }>("/api/internal/instagram/reject", { userId, postId });
}
