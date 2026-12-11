import { appUrl, loginUrl } from "@crackastore/auth/urls";
import { NextResponse, type NextRequest } from "next/server";

/** Evolution and the other apps call these with a shared secret, not a session. */
const PUBLIC_API_PREFIXES = ["/api/webhooks/", "/api/gateway/"];

/**
 * Optimistic check only (is there a session cookie?). The real check — a
 * valid session and a store membership — runs on the server in
 * requireWhatsAppContext / requireTenant.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (PUBLIC_API_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return NextResponse.next();
  }

  const hasSessionCookie = request.cookies
    .getAll()
    .some((cookie) => cookie.name.endsWith("better-auth.session_token"));
  if (hasSessionCookie) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  // Sign in on the platform, then come back to this page.
  return NextResponse.redirect(loginUrl(`${appUrl("whatsapp")}${pathname}${search}`));
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
