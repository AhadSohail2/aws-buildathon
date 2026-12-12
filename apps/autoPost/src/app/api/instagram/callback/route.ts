import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { encrypt } from "@/lib/encryption";
import { auth } from "@/lib/auth";
import { IG_OAUTH_STATE_COOKIE, stateMatches } from "@/lib/instagram/oauth-state";
import { instagramRedirectUri } from "@/lib/instagram/graph";
import {
  exchangeCode,
  exchangeForLongLivedUserToken,
  findInstagramTarget,
  inspectToken,
  verifyAppCredentials,
} from "@/lib/instagram/facebook-login";
import type { NextRequest } from "next/server";
import { loginUrl } from "@crackastore/auth/urls";

/**
 * GET /api/instagram/callback
 * Handles the redirect from the Facebook Login for Business dialog
 * ("Instagram API with Unified Login"). Works with both token types a Login
 * Configuration can issue (User or System-user access token):
 * code -> access token -> (user tokens only: long-lived swap) -> the linked
 * Instagram business account and a token for it (Page token when available).
 * Every step logs Meta's response; secrets, codes and tokens are never logged.
 *
 * The account is attached to the signed-in user, and only when the returned
 * `state` matches the one-time cookie set by /api/instagram/connect.
 */
export async function GET(req: NextRequest) {
  const appUrl = process.env.SOCIAL_APP_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3003";
  const session = await auth.api.getSession({ headers: req.headers });

  let res: NextResponse;
  if (!session?.user) {
    res = NextResponse.redirect(loginUrl(`${appUrl}/onboarding`));
  } else if (
    !stateMatches(
      req.nextUrl.searchParams.get("state"),
      req.cookies.get(IG_OAUTH_STATE_COOKIE)?.value
    )
  ) {
    console.warn("[Instagram OAuth] state mismatch; rejecting callback.");
    res = NextResponse.redirect(`${appUrl}/onboarding?ig_error=invalid_state`);
  } else {
    res = await handleCallback(req, session.user.id, appUrl);
  }

  // The state is single-use: clear it whatever the outcome.
  res.cookies.set(IG_OAUTH_STATE_COOKIE, "", { path: "/api/instagram", maxAge: 0 });
  return res;
}

async function handleCallback(
  req: NextRequest,
  userId: string,
  appUrl: string
): Promise<NextResponse> {
  const { searchParams } = new URL(req.url);
  const code = searchParams.get("code");
  const error = searchParams.get("error");

  // User cancelled, or Meta refused the login (e.g. "Permissions error").
  if (error) {
    const details = {
      error,
      error_code: searchParams.get("error_code"),
      error_reason: searchParams.get("error_reason"),
      error_description: searchParams.get("error_description"),
    };
    console.error("[Instagram Login] dialog returned an error", JSON.stringify(details));
    const msg = details.error_description || error;
    return NextResponse.redirect(
      `${appUrl}/onboarding?ig_error=${encodeURIComponent(msg)}`
    );
  }

  if (!code) {
    return NextResponse.redirect(`${appUrl}/onboarding?ig_error=missing_code`);
  }

  const appId = process.env.INSTAGRAM_APP_ID;
  const appSecret = process.env.INSTAGRAM_APP_SECRET;
  // Same helper and same NEXT_PUBLIC_APP_URL as /api/instagram/connect, so this
  // is byte-for-byte the redirect_uri the login dialog used.
  const redirectUri = instagramRedirectUri(appUrl);

  if (!appId || !appSecret) {
    console.error("[Instagram Login] INSTAGRAM_APP_ID or INSTAGRAM_APP_SECRET is missing.");
    return NextResponse.redirect(
      `${appUrl}/onboarding?ig_error=server_misconfigured`
    );
  }
  const creds = { appId, appSecret };

  console.log(
    "[Instagram Login] callback",
    JSON.stringify({
      client_id: appId,
      redirect_uri: redirectUri,
      code_length: code.length,
      app_secret_length: appSecret.length,
    })
  );

  try {
    // --- 1. Exchange the code for an access token ---
    const exchanged = await exchangeCode(creds, code, redirectUri);
    if ("error" in exchanged) {
      // Explain the failure: is the id/secret pair itself valid?
      const credsOk = await verifyAppCredentials(creds);
      console.error(
        "[Instagram Login] diagnosis",
        JSON.stringify({
          app_id_and_secret_valid: credsOk,
          hint: credsOk
            ? "App id/secret are valid; the code itself was rejected (expired, already used, redirect_uri not identical to the dialog's, or a different app issued it)."
            : "INSTAGRAM_APP_SECRET does not belong to INSTAGRAM_APP_ID (use App settings -> Basic -> App secret).",
        })
      );
      return NextResponse.redirect(
        `${appUrl}/onboarding?ig_error=token_exchange_failed`
      );
    }

    // --- 2. What kind of token did the Login Configuration issue? ---
    const info = await inspectToken(creds, exchanged.accessToken);
    if (info && info.app_id && info.app_id !== appId) {
      console.error("[Instagram Login] token belongs to a different app", info.app_id);
      return NextResponse.redirect(
        `${appUrl}/onboarding?ig_error=token_exchange_failed`
      );
    }

    // System-user tokens do not expire by default and cannot be "extended".
    // A user token is swapped for a long-lived one so Page tokens derived from
    // it never expire.
    let loginToken = exchanged.accessToken;
    if (info?.type === "USER") {
      const longLived = await exchangeForLongLivedUserToken(creds, loginToken);
      if (longLived) loginToken = longLived;
    }

    // --- 3. Find the Instagram business account and a token for it ---
    const target = await findInstagramTarget(loginToken, info);
    if (!target) {
      return NextResponse.redirect(
        `${appUrl}/onboarding?ig_error=no_ig_business_account`
      );
    }

    // Graph returns ids as strings, so there is no precision loss here.
    const igAccountId = target.igUserId;
    const igUsername = target.username;
    const igProfileImage = target.profilePictureUrl;
    const accessToken = target.accessToken;

    // --- 4. Save/update ConnectedAccount in DB ---
    // Record the stored token's real expiry (0 / missing = never expires).
    const storedInfo =
      target.tokenSource === "page" ? null : await inspectToken(creds, accessToken);
    const tokenExpiresAt =
      storedInfo?.expires_at && storedInfo.expires_at > 0
        ? new Date(storedInfo.expires_at * 1000)
        : null;

    console.log(
      "[Instagram Login] connected",
      JSON.stringify({
        ig_user_id: igAccountId,
        username: igUsername,
        page_id: target.pageId,
        token_source: target.tokenSource,
        login_token_type: info?.type ?? null,
        token_expires_at: tokenExpiresAt?.toISOString() ?? "never",
      })
    );

    // Encrypt the access token at rest (AES-256-GCM). Never store raw tokens.
    const encryptedAccessToken = encrypt(accessToken);

    const existing = await db.connectedAccount.findFirst({
      where: { userId, platform: "INSTAGRAM" },
    });

    if (existing) {
      await db.connectedAccount.update({
        where: { id: existing.id },
        data: {
          platformUserId: igAccountId,
          username: igUsername,
          profileImage: igProfileImage,
          accessToken: encryptedAccessToken,
          tokenExpiresAt,
          isConnected: true,
          // Reconnecting clears a previous TOKEN_EXPIRED state.
          accountState: "ACTIVE",
          lastSyncAt: new Date(),
        },
      });
    } else {
      await db.connectedAccount.create({
        data: {
          userId,
          platform: "INSTAGRAM",
          platformUserId: igAccountId,
          username: igUsername,
          displayName: igUsername,
          profileImage: igProfileImage,
          accessToken: encryptedAccessToken,
          tokenExpiresAt,
          isConnected: true,
          lastSyncAt: new Date(),
        },
      });
    }

    // --- 5. Advance onboarding step to 3 (Analyzing) ---
    await db.brandProfile.update({
      where: { userId },
      data: { onboardingStep: 3 },
    });

    // Redirect back to onboarding — the page will detect step=3 and auto-start analysis
    return NextResponse.redirect(`${appUrl}/onboarding?ig_connected=1`);
  } catch (err) {
    console.error("[Instagram Callback Error]", err);
    return NextResponse.redirect(
      `${appUrl}/onboarding?ig_error=unexpected_error`
    );
  }
}
