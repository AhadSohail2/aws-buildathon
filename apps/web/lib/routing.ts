/**
 * Host routing, kept pure so it can be unit-tested. No database calls:
 * the store host is passed through to /sites/[host], which resolves it.
 */

export type Route =
  | { kind: "next" }
  | { kind: "rewrite"; path: string }
  | { kind: "redirect"; path: string };

export interface RoutingConfig {
  /** Host serving the merchant admin, e.g. "app.crackastore.com" or "localhost:3000". */
  appHost: string;
  rootDomain: string;
}

export function hostOnly(host: string): string {
  return host.trim().toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
}

export function isAppHost(host: string, cfg: RoutingConfig): boolean {
  const h = hostOnly(host);
  const app = hostOnly(cfg.appHost);
  // www and the bare name are the same site: never bounce between them
  // (Vercel may redirect one to the other, which would loop).
  const bare = (x: string) => x.replace(/^www\./, "");
  // Vercel's own addresses (production and previews) always open the app.
  if (h.endsWith(".vercel.app")) return true;
  return bare(h) === bare(app) || h === `app.${cfg.rootDomain}` || h === "localhost" || h === "127.0.0.1";
}

/** The admin's origin; local hosts stay on http. */
export function appOrigin(appHost: string): string {
  const h = hostOnly(appHost);
  return `${h === "localhost" || h === "127.0.0.1" ? "http" : "https"}://${appHost.trim().toLowerCase()}`;
}

/** The bare domain and www serve the landing page, not a store. */
export function isMarketingHost(host: string, cfg: RoutingConfig): boolean {
  const h = hostOnly(host);
  return h === cfg.rootDomain || h === `www.${cfg.rootDomain}`;
}

const STORE_PASSTHROUGH = /^\/(api|_next|media)\//;

export function route(
  { host, pathname, search, hasSessionCookie }: { host: string; pathname: string; search: string; hasSessionCookie: boolean },
  cfg: RoutingConfig,
): Route {
  // The app host wins: a single-domain deploy (e.g. crackastore.vercel.app as
  // both APP_HOST and ROOT_DOMAIN) serves sign-in and admin on that host.
  if (isAppHost(host, cfg)) {
    // Optimistic check only; the real session check runs on the server.
    if (pathname.startsWith("/admin") && !hasSessionCookie) {
      return { kind: "redirect", path: `/login?next=${encodeURIComponent(pathname + search)}` };
    }
    return { kind: "next" };
  }

  if (isMarketingHost(host, cfg)) {
    // Sign-in and the admin live on the app host only (APP_HOST, not a guessed "app." subdomain).
    if (/^\/(admin|login|signup|start|forgot-password|reset-password|invite)(\/|$)/.test(pathname)) {
      return { kind: "redirect", path: `${appOrigin(cfg.appHost)}${pathname}${search}` };
    }
    return { kind: "next" };
  }

  // Every other host is a store: platform subdomain, custom domain, or <slug>.localhost.
  if (STORE_PASSTHROUGH.test(pathname)) return { kind: "next" };
  const store = hostOnly(host);
  // Never let a store host reach admin or another store's pages.
  if (pathname.startsWith("/sites/") || pathname.startsWith("/admin")) return { kind: "rewrite", path: `/sites/${store}/__not-found` };
  return { kind: "rewrite", path: `/sites/${store}${pathname === "/" ? "" : pathname}${search}` };
}
