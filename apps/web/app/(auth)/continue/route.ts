import { cookieDomain, safeReturnTo, trustedAppOrigins } from "@crackastore/auth";
import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/data/tenant";

/** Set while a signed-in visitor is sent back to another app. */
const BOUNCE_COOKIE = "cs_continue";

/**
 * A signed-in visitor going back to another app (?next=https://social…).
 *
 * Sessions made before AUTH_COOKIE_DOMAIN was set have a cookie only this host
 * can read, so the other app sends them straight back here: a sign-in loop.
 * This moves the auth cookies to the shared domain first. If the visitor comes
 * back again within a minute anyway, it shows the sign-in form instead of
 * looping, so signing in again makes a fresh, shared session.
 */
export async function GET(request: NextRequest) {
  const next = request.nextUrl.searchParams.get("next");
  const target = safeReturnTo(next, trustedAppOrigins(), "/admin");
  const session = await getSession();

  if (!session || request.cookies.has(BOUNCE_COOKIE)) {
    const login = new URL("/login", request.url);
    if (next) login.searchParams.set("next", next);
    if (session) login.searchParams.set("fresh", "1");
    const res = NextResponse.redirect(login);
    res.cookies.delete(BOUNCE_COOKIE);
    return res;
  }

  const res = NextResponse.redirect(new URL(target, request.url));
  res.cookies.set(BOUNCE_COOKIE, "1", { path: "/", maxAge: 60, httpOnly: true, secure: true, sameSite: "lax" });
  if (cookieDomain) {
    const expires = new Date(session.session.expiresAt).toUTCString();
    for (const { name, value } of request.cookies.getAll()) {
      if (!name.includes("better-auth.")) continue;
      // Drop the host-only copy, then write the same value for every subdomain.
      res.headers.append("set-cookie", `${name}=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax`);
      res.headers.append(
        "set-cookie",
        `${name}=${value}; Domain=${cookieDomain}; Path=/; Expires=${expires}; Secure; HttpOnly; SameSite=Lax`,
      );
    }
  }
  return res;
}
