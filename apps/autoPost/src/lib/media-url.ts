/**
 * Turn a stored S3 URL into a URL the browser can display.
 *
 * Images are stored with their public S3 URL (Instagram needs that URL to
 * fetch the image when publishing). Some networks block *.amazonaws.com, so
 * in the app we load S3 images through our own server instead:
 * /api/media?key=<object key>. Non-S3 URLs (Instagram CDN, Unsplash, blob:
 * previews) are returned unchanged.
 *
 * Safe to import from client components: no server-only dependencies.
 */
const S3_HOST = /\.s3[.-]([a-z0-9-]+\.)?amazonaws\.com$/i;

export function mediaUrl(url: string): string;
export function mediaUrl(url: string | null | undefined): string | undefined;
export function mediaUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    if (!S3_HOST.test(parsed.hostname)) return url;
    const key = decodeURIComponent(parsed.pathname.replace(/^\/+/, ""));
    if (!key) return url;
    return `/api/media?key=${encodeURIComponent(key)}`;
  } catch {
    return url;
  }
}
