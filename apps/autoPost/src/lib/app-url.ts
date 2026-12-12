import { appUrl, loginUrl } from "@crackastore/auth/urls";

/** Public origin of this app (SOCIAL_APP_URL; http://localhost:3003 in development). */
export const socialAppUrl = () => appUrl("social");

/** Platform sign-in, returning here afterwards. */
export function platformLoginUrl(path = "/dashboard"): string {
  return loginUrl(`${socialAppUrl()}${path}`);
}

/** Platform sign-up, returning here afterwards. */
export function platformSignupUrl(path = "/dashboard"): string {
  return `${appUrl("platform")}/signup?next=${encodeURIComponent(`${socialAppUrl()}${path}`)}`;
}
