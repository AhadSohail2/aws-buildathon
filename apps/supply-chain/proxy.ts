import { appUrl, loginUrl } from "@crackastore/auth/urls";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Optimistic check only (is there a session cookie?). The real check — a
 * valid session and a store membership — runs on the server in
 * requireSupplyChainContext.
 */
export function proxy(request: NextRequest) {
  // API routes check their own callers: a session, a merchant API key (REST,
  // MCP) or the shared secret of the gateway / Store / cron.
  if (request.nextUrl.pathname.startsWith("/api/")) return NextResponse.next();

  const hasSessionCookie = request.cookies
    .getAll()
    .some((cookie) => cookie.name.endsWith("better-auth.session_token"));
  if (hasSessionCookie) return NextResponse.next();

  const { pathname, search } = request.nextUrl;
  // Sign in on the platform, then come back to this page.
  return NextResponse.redirect(loginUrl(`${appUrl("supplyChain")}${pathname}${search}`));
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
