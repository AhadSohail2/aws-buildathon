import { appUrl } from "@crackastore/auth/urls";
import { NextResponse, type NextRequest } from "next/server";

/**
 * The WhatsApp gateway has no dashboard. Evolution (webhook) and the other
 * apps (gateway) call its APIs with a shared secret; anything else goes to
 * the WhatsApp page in the Store admin.
 */
// /api/cron/ checks CRON_SECRET or INTERNAL_API_SECRET itself.
const PUBLIC_API_PREFIXES = ["/api/webhooks/", "/api/gateway/", "/api/cron/"];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (PUBLIC_API_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return NextResponse.next();
  }
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return NextResponse.redirect(`${appUrl("platform")}/admin/whatsapp`);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
