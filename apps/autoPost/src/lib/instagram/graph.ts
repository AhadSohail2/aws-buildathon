/**
 * Meta Graph API endpoints for Instagram (Facebook Login for Business).
 *
 * The Instagram account is reached through the Facebook Page it is linked to:
 * all calls go to graph.facebook.com with the Page access token, addressing
 * the Instagram business account by its id (never `/me`).
 *
 * Bump GRAPH_VERSION here to upgrade every Instagram call at once. Use a
 * version listed in Meta's changelog: an unreleased one (e.g. v28.0 in Dec
 * 2026) still answers some reads, but /oauth/access_token and /debug_token
 * fail with "An unknown error has occurred" (code 1).
 */
export const GRAPH_VERSION = "v27.0";
export const GRAPH_BASE = `https://graph.facebook.com/${GRAPH_VERSION}`;
export const FACEBOOK_OAUTH_DIALOG = `https://www.facebook.com/${GRAPH_VERSION}/dialog/oauth`;

/** Redirect URI registered in the Meta app; must match exactly in both legs. */
export function instagramRedirectUri(appUrl: string): string {
  return `${appUrl}/api/instagram/callback`;
}
