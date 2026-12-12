import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { IG_OAUTH_STATE_COOKIE } from "@/lib/instagram/oauth-state";
import { FACEBOOK_OAUTH_DIALOG, instagramRedirectUri } from "@/lib/instagram/graph";

/**
 * GET /api/instagram/connect
 * Starts "Instagram API with Facebook Login for Business": redirects the
 * signed-in user to the Facebook OAuth dialog. The permissions requested
 * (instagram_basic, instagram_content_publish, pages_show_list, ...) come from
 * the Login Configuration named by INSTAGRAM_LOGIN_CONFIG_ID, not a scope list.
 */
export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const appId = process.env.INSTAGRAM_APP_ID;
  const configId = process.env.INSTAGRAM_LOGIN_CONFIG_ID;
  const appUrl = process.env.SOCIAL_APP_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3003";

  if (!appId || !configId) {
    return NextResponse.json(
      {
        error:
          "Instagram login is not configured. Set INSTAGRAM_APP_ID and INSTAGRAM_LOGIN_CONFIG_ID in .env",
      },
      { status: 500 }
    );
  }

  // Random one-time value tying this OAuth round-trip to this browser.
  const state = randomBytes(32).toString("hex");

  const params = new URLSearchParams({
    client_id: appId,
    config_id: configId,
    redirect_uri: instagramRedirectUri(appUrl),
    response_type: "code",
    override_default_response_type: "true",
    state,
  });

  // Logged so it can be compared with the callback's exchange (no secrets here).
  console.log(
    "[Instagram Login] connect",
    JSON.stringify({ client_id: appId, config_id: configId, redirect_uri: params.get("redirect_uri") })
  );

  const res = NextResponse.redirect(`${FACEBOOK_OAUTH_DIALOG}?${params}`);
  // The callback only accepts a `state` that matches this cookie, so a
  // callback URL crafted elsewhere cannot attach an account to this user.
  res.cookies.set(IG_OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/instagram",
    maxAge: 10 * 60,
  });
  return res;
}
