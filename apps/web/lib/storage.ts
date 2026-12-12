import "server-only";

import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import sharp, { type Metadata } from "sharp";

/**
 * Merchant media. Images are verified by decoding (not by extension),
 * stripped of metadata, and stored as WebP at fixed widths so the CDN can
 * serve them without an image optimizer.
 *
 * When AWS_S3_BUCKET is set, objects are stored in that bucket. Reads fall
 * back to local disk (UPLOAD_DIR) so files uploaded before S3 still serve.
 * The browser always loads them through /media, using the server's credentials.
 */

export const IMAGE_WIDTHS = [400, 800, 1200] as const;
const MAX_BYTES = 8 * 1024 * 1024;
const ALLOWED = new Set(["jpeg", "png", "webp", "avif", "heif"]);

// turbopackIgnore: these paths are runtime data, not source files to trace into the build.
const root = () => path.resolve(/* turbopackIgnore: true */ process.env.UPLOAD_DIR ?? path.join(/* turbopackIgnore: true */ process.cwd(), ".uploads"));

function bucketName() {
  return process.env.AWS_S3_BUCKET?.trim() ?? "";
}

let client: S3Client | undefined;
function s3() {
  if (!client) {
    client = new S3Client({ region: process.env.AWS_REGION?.trim() || "us-east-1" });
  }
  return client;
}

/** Keys look like "<tenantId>/<hash>-800.webp"; nothing else is ever read. */
export function isSafeKey(key: string): boolean {
  return /^[a-z0-9]{10,40}\/[a-f0-9]{16}-(400|800|1200)\.webp$/.test(key);
}

async function putLocal(key: string, data: Buffer) {
  const file = path.join(/* turbopackIgnore: true */ root(), key);
  await mkdir(/* turbopackIgnore: true */ path.dirname(file), { recursive: true });
  await writeFile(/* turbopackIgnore: true */ file, data);
}

async function put(key: string, data: Buffer) {
  const bucket = bucketName();
  if (!bucket) {
    await putLocal(key, data);
    return;
  }
  await s3().send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: data,
      ContentType: "image/webp",
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );
}

async function readLocal(key: string): Promise<Buffer | null> {
  try {
    return await readFile(/* turbopackIgnore: true */ path.join(/* turbopackIgnore: true */ root(), key));
  } catch {
    return null;
  }
}

export async function getObject(key: string): Promise<Buffer | null> {
  if (!isSafeKey(key)) return null;
  const bucket = bucketName();
  if (bucket) {
    try {
      const obj = await s3().send(new GetObjectCommand({ Bucket: bucket, Key: key }));
      if (!obj.Body) return readLocal(key);
      return Buffer.from(await obj.Body.transformToByteArray());
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      const status = (err as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
      if (name !== "NoSuchKey" && name !== "NotFound" && status !== 404) throw err;
    }
  }
  return readLocal(key);
}

export interface StoredImage {
  /** Base key without width: "<tenantId>/<hash>". */
  key: string;
  width: number;
  height: number;
  alt: string;
}

export class ImageError extends Error {}

export async function storeProductImage(tenantId: string, file: File, alt: string): Promise<StoredImage> {
  if (file.size > MAX_BYTES) throw new ImageError("Images must be 8 MB or smaller.");
  const input = Buffer.from(await file.arrayBuffer());
  let meta: Metadata;
  try {
    meta = await sharp(input).metadata();
  } catch {
    throw new ImageError("That file isn’t an image we can read.");
  }
  if (!meta.format || !ALLOWED.has(meta.format)) throw new ImageError("Use JPG, PNG, WebP or AVIF.");

  const hash = createHash("sha256").update(input).digest("hex").slice(0, 16);
  const base = `${tenantId}/${hash}`;
  let size = { width: meta.width ?? 0, height: meta.height ?? 0 };
  for (const w of IMAGE_WIDTHS) {
    const { data, info } = await sharp(input)
      .rotate()
      .resize({ width: w, withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer({ resolveWithObject: true });
    await put(`${base}-${w}.webp`, data);
    if (w === 1200) size = { width: info.width, height: info.height };
  }
  return { key: base, ...size, alt: alt.slice(0, 120) };
}

export const imageUrl = (key: string, width: (typeof IMAGE_WIDTHS)[number] = 800) => `/media/${key}-${width}.webp`;
