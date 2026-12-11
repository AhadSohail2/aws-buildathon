import "server-only";

import { prisma, type MemberRole } from "@crackastore/db";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth, cookieDomain } from "./auth";
import { appUrl, loginUrl } from "./urls";

/** The store a merchant is working on, chosen in the platform's store switcher. */
export const ACTIVE_STORE_COOKIE = "kb_store";

/**
 * Cookie options for the active-store cookie. Shares the session cookie's
 * domain, so switching stores on the platform switches them in every app.
 */
export function activeStoreCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    ...(cookieDomain ? { domain: cookieDomain } : {}),
  };
}

/** Clears the active-store cookie (domain must match the one it was set with). */
export async function clearActiveStoreCookie() {
  (await cookies()).delete({ name: ACTIVE_STORE_COOKIE, path: "/", ...(cookieDomain ? { domain: cookieDomain } : {}) });
}

/** Current session or null. Reads request headers. Memoised per request. */
export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }));

export interface StoreRef {
  id: string;
  slug: string;
  name: string;
}

export interface AppContext {
  user: { id: string; name: string; email: string; emailVerified: boolean };
  /** The active store: the one picked on the platform, else the oldest membership. */
  tenant: StoreRef;
  role: MemberRole;
  stores: StoreRef[];
}

export type AppContextResult =
  | { ok: true; context: AppContext }
  | { ok: false; reason: "signed-out" | "no-store" };

/**
 * The signed-in merchant and their active store, for any app. Returns a
 * reason instead of redirecting, so API routes can answer 401/403.
 * Memoised per request.
 */
export const loadAppContext = cache(async (): Promise<AppContextResult> => {
  const session = await getSession();
  if (!session) return { ok: false, reason: "signed-out" };

  const memberships = await prisma().membership.findMany({
    where: { userId: session.user.id },
    include: { tenant: { select: { id: true, slug: true, name: true } } },
    orderBy: { createdAt: "asc" },
  });
  if (memberships.length === 0) return { ok: false, reason: "no-store" };

  const chosen = (await cookies()).get(ACTIVE_STORE_COOKIE)?.value;
  const active = memberships.find((m) => m.tenantId === chosen) ?? memberships[0]!;

  return {
    ok: true,
    context: {
      user: {
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
        emailVerified: session.user.emailVerified,
      },
      tenant: active.tenant,
      role: active.role,
      stores: memberships.map((m) => m.tenant),
    },
  };
});

/**
 * For pages in apps other than the platform: the signed-in merchant and store,
 * or a redirect to the platform's sign-in (coming back to `returnTo`, an
 * absolute URL in this app) or to its "create a store" step.
 */
export async function requireAppContext(returnTo: string): Promise<AppContext> {
  const result = await loadAppContext();
  if (result.ok) return result.context;
  if (result.reason === "signed-out") redirect(loginUrl(returnTo));
  redirect(`${appUrl("platform")}/start`);
}

/** Sign out of every app (one shared session), then go to the platform sign-in. */
export async function signOutEverywhere(returnTo?: string): Promise<never> {
  await auth.api.signOut({ headers: await headers() });
  redirect(returnTo ? loginUrl(returnTo) : `${appUrl("platform")}/login`);
}
