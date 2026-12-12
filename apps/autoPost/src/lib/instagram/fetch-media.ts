import type { ImagePost, InstagramMediaItem } from "./types";
import { GRAPH_BASE } from "./graph";

/** Maximum number of image posts we analyze for a brand. */
export const MAX_IMAGE_POSTS = 12;

/**
 * Thrown when the account has media but none of it is an analyzable image.
 */
export class NoImagePostsError extends Error {
  constructor() {
    super("NO_IMAGE_POSTS");
    this.name = "NoImagePostsError";
  }
}

/**
 * Thrown when the account has no media at all.
 */
export class NoPostsError extends Error {
  constructor() {
    super("NO_POSTS");
    this.name = "NoPostsError";
  }
}

/**
 * Fetch the connected account's recent media via the Graph API (graph.facebook.com),
 * normalize it to analyzable image posts, and return up to MAX_IMAGE_POSTS of them.
 *
 * Rules:
 *  - Keep IMAGE posts directly.
 *  - For CAROUSEL_ALBUM, use the first IMAGE child only.
 *  - Skip VIDEO entirely (reels/videos are never analyzed).
 *
 * @param accessToken A DECRYPTED Page access token.
 * @param igUserId    The Instagram business account id (ConnectedAccount.platformUserId).
 */
export async function fetchInstagramImagePosts(
  accessToken: string,
  igUserId: string
): Promise<ImagePost[]> {
  // Fetch more than we need (some will be videos) so we can still reach 12 images.
  const fields = [
    "id",
    "caption",
    "media_type",
    "media_url",
    "thumbnail_url",
    "timestamp",
    "children{id,media_type,media_url}",
  ].join(",");

  const url =
    `${GRAPH_BASE}/${encodeURIComponent(igUserId)}/media` +
    `?fields=${encodeURIComponent(fields)}` +
    `&limit=50` +
    `&access_token=${encodeURIComponent(accessToken)}`;

  const res = await fetch(url);

  if (!res.ok) {
    const errText = await res.text();
    console.error("[IG Graph API Error]", res.status, errText);
    throw new Error(`Instagram Graph API error: ${res.status}`);
  }

  const json = (await res.json()) as { data?: InstagramMediaItem[] };
  const items = json.data ?? [];

  if (items.length === 0) {
    throw new NoPostsError();
  }

  const imagePosts: ImagePost[] = [];

  for (const item of items) {
    if (imagePosts.length >= MAX_IMAGE_POSTS) break;

    const caption = item.caption?.trim() ?? "";

    if (item.media_type === "IMAGE" && item.media_url) {
      imagePosts.push({ id: item.id, imageUrl: item.media_url, caption });
      continue;
    }

    if (item.media_type === "CAROUSEL_ALBUM") {
      const firstImageChild = item.children?.data.find(
        (child) => child.media_type === "IMAGE" && child.media_url
      );
      if (firstImageChild?.media_url) {
        imagePosts.push({
          id: item.id,
          imageUrl: firstImageChild.media_url,
          caption,
        });
      }
      continue;
    }

    // VIDEO and anything else is skipped.
  }

  if (imagePosts.length === 0) {
    throw new NoImagePostsError();
  }

  return imagePosts;
}

/** A recent post's id + ISO publish timestamp (used for miss detection). */
export interface InstagramPostTime {
  id: string;
  /** ISO 8601 timestamp from the Graph API (UTC with offset). */
  timestamp: string;
}

/**
 * Fetch the timestamps of the account's most recent media (any media type),
 * used by the miss-detection agent to decide whether a post already went live
 * today. Throws on API errors so callers can avoid a false "missed" verdict.
 *
 * @param accessToken A DECRYPTED Page access token.
 * @param igUserId    The Instagram business account id (ConnectedAccount.platformUserId).
 * @param limit       How many recent items to inspect (default 10).
 */
export async function fetchInstagramPostTimestamps(
  accessToken: string,
  igUserId: string,
  limit = 10
): Promise<InstagramPostTime[]> {
  const url =
    `${GRAPH_BASE}/${encodeURIComponent(igUserId)}/media` +
    `?fields=${encodeURIComponent("id,timestamp")}` +
    `&limit=${limit}` +
    `&access_token=${encodeURIComponent(accessToken)}`;

  const res = await fetch(url);

  if (!res.ok) {
    const errText = await res.text();
    console.error("[IG Graph API Error]", res.status, errText);
    const error = new Error(`Instagram Graph API error: ${res.status}`) as Error & {
      status?: number;
    };
    error.status = res.status;
    throw error;
  }

  const json = (await res.json()) as { data?: InstagramMediaItem[] };
  return (json.data ?? [])
    .filter((item): item is InstagramMediaItem & { timestamp: string } =>
      Boolean(item.timestamp)
    )
    .map((item) => ({ id: item.id, timestamp: item.timestamp }));
}
