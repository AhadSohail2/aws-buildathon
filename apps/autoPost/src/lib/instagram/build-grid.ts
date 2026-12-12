import sharp from "sharp";
import { uploadBuffer } from "@/lib/s3";
import type { ImagePost } from "./types";

/** Size of each cell in the composed grid. */
const CELL = 300;
/** Neutral backdrop used to pad short grids (warm off-white). */
const PAD_BACKGROUND = { r: 245, g: 245, b: 244 };
/** Longest-edge size for the individual detail crops. */
const DETAIL_SIZE = 512;
/** Grids are only worthwhile with 3+ images. */
const MIN_FOR_GRID = 3;

export interface BuiltFeedImages {
  /** Composed grid JPEG, or null when there were too few images for a grid. */
  gridBuffer: Buffer | null;
  /** base64 data URL of the grid for OpenAI, or null. */
  gridDataUrl: string | null;
  /** base64 data URLs of up to 3 detail crops (index 0, middle, last). */
  detailDataUrls: string[];
  /** Number of images successfully downloaded and used. */
  imageCount: number;
}

function toDataUrl(buffer: Buffer): string {
  return `data:image/jpeg;base64,${buffer.toString("base64")}`;
}

/**
 * Download all post images into memory. Instagram CDN URLs expire, so we never
 * persist them — we only keep the bytes long enough to compose the grid.
 * Failed downloads are silently skipped.
 */
async function downloadImages(posts: ImagePost[]): Promise<Buffer[]> {
  const results = await Promise.allSettled(
    posts.map(async (post): Promise<Buffer> => {
      const res = await fetch(post.imageUrl);
      if (!res.ok) {
        throw new Error(`Failed to download image: ${res.status}`);
      }
      return Buffer.from(await res.arrayBuffer());
    })
  );

  const buffers: Buffer[] = [];
  for (const r of results) {
    if (r.status === "fulfilled") buffers.push(r.value);
  }
  return buffers;
}

/**
 * Adaptive grid layout. Targets a square-ish grid capped at 3 columns:
 *  - 7-9 images -> 3x3
 *  - 4-6 images -> 3 columns, 2 rows
 *  - 3 images   -> 3 columns, 1 row
 */
function gridDimensions(n: number): { cols: number; rows: number } {
  const cols = Math.min(3, Math.ceil(Math.sqrt(n)));
  const rows = Math.ceil(n / cols);
  return { cols, rows };
}

/**
 * Compose the adaptive feed grid from already-downloaded buffers.
 * Returns null when there are fewer than MIN_FOR_GRID images.
 */
async function composeGrid(buffers: Buffer[]): Promise<Buffer | null> {
  if (buffers.length < MIN_FOR_GRID) return null;

  const { cols, rows } = gridDimensions(buffers.length);

  const cells = await Promise.all(
    buffers.map(async (buf, i) => {
      const resized = await sharp(buf)
        .resize(CELL, CELL, { fit: "cover", position: "centre" })
        .toBuffer();
      const col = i % cols;
      const row = Math.floor(i / cols);
      return { input: resized, left: col * CELL, top: row * CELL };
    })
  );

  return sharp({
    create: {
      width: cols * CELL,
      height: rows * CELL,
      channels: 3,
      background: PAD_BACKGROUND,
    },
  })
    .composite(cells)
    .jpeg({ quality: 80 })
    .toBuffer();
}

/**
 * Pick up to 3 distinct detail crops at index 0, middle, and last.
 */
async function buildDetails(buffers: Buffer[]): Promise<Buffer[]> {
  if (buffers.length === 0) return [];

  const last = buffers.length - 1;
  const indices = Array.from(
    new Set([0, Math.floor(buffers.length / 2), last])
  );

  return Promise.all(
    indices.map((i) =>
      sharp(buffers[i])
        .resize(DETAIL_SIZE, DETAIL_SIZE, {
          fit: "inside",
          withoutEnlargement: true,
        })
        .jpeg({ quality: 82 })
        .toBuffer()
    )
  );
}

/**
 * Download post images and produce the grid + detail crops used for analysis.
 */
export async function buildFeedImages(
  posts: ImagePost[]
): Promise<BuiltFeedImages> {
  const buffers = await downloadImages(posts);

  const [gridBuffer, details] = await Promise.all([
    composeGrid(buffers),
    buildDetails(buffers),
  ]);

  return {
    gridBuffer,
    gridDataUrl: gridBuffer ? toDataUrl(gridBuffer) : null,
    detailDataUrls: details.map(toDataUrl),
    imageCount: buffers.length,
  };
}

/**
 * Upload a composed grid to S3 and return its public URL.
 */
export async function uploadFeedGrid(
  accountId: string,
  gridBuffer: Buffer
): Promise<string> {
  const key = `feed-grids/${accountId}/${Date.now()}.jpg`;
  return uploadBuffer(key, gridBuffer, "image/jpeg");
}
