import "server-only";

import { timingSafeEqual } from "node:crypto";

/** Calls between our own apps carry INTERNAL_API_SECRET in x-internal-secret. */
export function hasInternalSecret(req: Request): boolean {
  const secret = process.env.INTERNAL_API_SECRET;
  const given = req.headers.get("x-internal-secret") ?? "";
  if (!secret || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}
