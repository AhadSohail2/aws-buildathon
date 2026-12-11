/**
 * Where each app lives, and which URLs are safe to send a user back to after
 * signing in. Pure functions with no server imports, so client components can
 * use them too.
 *
 * Each app is deployed on its own host. Sign-in lives only on the platform
 * (BETTER_AUTH_URL); the other apps send signed-out users there with
 * `?next=<their absolute URL>`, and the platform sends them back.
 */

export type AppKey = "platform" | "whatsapp" | "supplyChain" | "social";

/** Env variable holding each app's public URL (origin, no trailing slash needed). */
export const APP_URL_ENV: Record<AppKey, string> = {
  platform: "BETTER_AUTH_URL",
  whatsapp: "WHATSAPP_APP_URL",
  supplyChain: "SUPPLY_CHAIN_APP_URL",
  social: "SOCIAL_APP_URL",
};

/** Local development defaults (each app's `next dev` port). */
const DEV_DEFAULTS: Record<AppKey, string> = {
  platform: "http://localhost:3000",
  whatsapp: "http://localhost:3001",
  supplyChain: "http://localhost:3002",
  social: "http://localhost:3003",
};

type Env = Record<string, string | undefined>;

const clean = (url: string | undefined) => url?.trim().replace(/\/+$/, "") || undefined;

/** Public base URL of an app, from env, falling back to its local dev port. */
export function appUrl(app: AppKey, env: Env = process.env): string {
  return clean(env[APP_URL_ENV[app]]) ?? DEV_DEFAULTS[app];
}

function originOf(url: string): string | null {
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.origin : null;
  } catch {
    return null;
  }
}

/**
 * Every origin allowed to receive users and auth callbacks: the platform (and
 * its www / bare twin), each configured app, and AUTH_TRUSTED_ORIGINS (comma
 * separated) for anything else, e.g. a preview deployment.
 */
export function trustedAppOrigins(env: Env = process.env): string[] {
  const urls: string[] = [];
  const platform = clean(env.BETTER_AUTH_URL);
  if (platform) {
    urls.push(platform, platform.replace("://www.", "://"), platform.replace("://", "://www.").replace("://www.www.", "://www."));
  }
  for (const app of ["whatsapp", "supplyChain", "social"] as const) {
    const url = clean(env[APP_URL_ENV[app]]);
    if (url) urls.push(url);
  }
  for (const extra of (env.AUTH_TRUSTED_ORIGINS ?? "").split(",")) {
    if (extra.trim()) urls.push(extra.trim());
  }
  return [...new Set(urls.map(originOf).filter((o): o is string => o !== null))];
}

/**
 * Where to go after signing in. Same-site paths ("/admin/orders") are always
 * fine; absolute URLs only when their origin is one of our apps. Anything
 * else, including "//evil.com" and "/\evil.com", falls back.
 */
export function safeReturnTo(next: string | null | undefined, allowedOrigins: readonly string[], fallback = "/admin"): string {
  if (!next) return fallback;
  if (next.startsWith("/")) {
    return next.startsWith("//") || next.startsWith("/\\") ? fallback : next;
  }
  const origin = originOf(next);
  return origin && allowedOrigins.includes(origin) ? new URL(next).toString() : fallback;
}

/** The platform sign-in page, returning to `returnTo` afterwards. */
export function loginUrl(returnTo: string, env: Env = process.env): string {
  return `${appUrl("platform", env)}/login?next=${encodeURIComponent(returnTo)}`;
}
