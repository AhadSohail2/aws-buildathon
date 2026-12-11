import { NextResponse, type NextRequest } from "next/server";
import { ROOT_DOMAIN } from "./lib/config";
import { route } from "./lib/routing";

const cfg = {
  appHost: process.env.APP_HOST ?? "localhost:3000",
  rootDomain: ROOT_DOMAIN,
};

export function proxy(req: NextRequest) {
  const host = req.headers.get("host") ?? "";
  const hasSessionCookie = req.cookies.getAll().some((c) => c.name.endsWith("better-auth.session_token"));
  const r = route({ host, pathname: req.nextUrl.pathname, search: req.nextUrl.search, hasSessionCookie }, cfg);

  if (r.kind === "redirect") return NextResponse.redirect(new URL(r.path, req.url));
  if (r.kind === "rewrite") return NextResponse.rewrite(new URL(r.path, req.url));
  return NextResponse.next();
}

export const config = {
  // Skip static assets and image files.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico|txt|xml)$).*)"],
};
