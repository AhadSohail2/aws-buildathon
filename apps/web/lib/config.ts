/**
 * Platform domains, in one place.
 *   crackastore.com            marketing site
 *   app.crackastore.com        merchant admin (APP_HOST)
 *   <slug>.crackastore.com     each store's free address
 *   stores.crackastore.com     CNAME target for merchants' own domains
 */
export const ROOT_DOMAIN = process.env.ROOT_DOMAIN ?? "crackastore.com";

/** Where merchants point their own domain's CNAME. */
export const STORES_CNAME_TARGET = `stores.${ROOT_DOMAIN}`;

/** A store's free platform address. */
export const platformHost = (slug: string) => `${slug}.${ROOT_DOMAIN}`;

/**
 * Absolute link to the admin host (sign-in, sign-up, admin). The landing site
 * may be on another host (www, the bare domain), and a client-side fetch
 * across hosts is blocked by CORS, so these must be full page loads.
 */
export const appUrl = (path: string) => `${(process.env.BETTER_AUTH_URL ?? "").replace(/\/$/, "")}${path}`;
