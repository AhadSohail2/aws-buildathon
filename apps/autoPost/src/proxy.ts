import { appUrl, loginUrl } from "@crackastore/auth/urls";
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_PATHS = new Set([
  "/posts/approved",
  "/posts/rejected",
  "/posts/link-expired",
  "/posts/already-actioned",
]);

/**
 * Optimistic check only (is there a session cookie?). The real check — a
 * valid session and a store membership — runs on the server in
 * requireSocialContext / auth.api.getSession.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (
    pathname.startsWith("/api/") ||
    pathname.startsWith("/_next") ||
    pathname.includes(".")
  ) {
    return NextResponse.next();
  }

  if (PUBLIC_PATHS.has(pathname) || pathname.startsWith("/auth")) {
    return NextResponse.next();
  }

  const hasSessionCookie = request.cookies
    .getAll()
    .some((cookie) => cookie.name.endsWith("better-auth.session_token"));
  if (hasSessionCookie) return NextResponse.next();

  return NextResponse.redirect(loginUrl(`${appUrl("social")}${pathname}${search}`));
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
