import { timingSafeEqual } from "crypto";

/**
 * Cookie holding the random OAuth `state` for the Instagram connect flow.
 * Set by /api/instagram/connect, checked and cleared by /api/instagram/callback.
 */
export const IG_OAUTH_STATE_COOKIE = "ig_oauth_state";

/** Constant-time comparison of the returned `state` with the cookie value. */
export function stateMatches(
  returned: string | null,
  expected: string | undefined
): boolean {
  if (!returned || !expected) return false;
  const a = Buffer.from(returned);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
