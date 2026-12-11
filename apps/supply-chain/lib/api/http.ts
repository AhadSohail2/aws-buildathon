import "server-only";

import { timingSafeEqual } from "node:crypto";
import { loadAppContext } from "@crackastore/auth";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { resolveApiKey } from "@/lib/supply/apiKeys";
import { SupplyError, type SupplyCtx } from "@/lib/supply/context";

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

/** Map service errors to HTTP. Unexpected errors are logged, not leaked. */
export function errorResponse(e: unknown) {
  if (e instanceof ZodError) {
    return json(
      { error: "Invalid input", issues: e.issues.map((i) => ({ path: i.path.join("."), message: i.message })) },
      400,
    );
  }
  if (e instanceof SupplyError) return json({ error: e.message, code: e.code }, e.status);
  if (e instanceof Response) return e;
  console.error("supply api error", e);
  return json({ error: "Something went wrong" }, 500);
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new SupplyError("Body must be JSON");
  }
}

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** The shared app-to-app secret (gateway, Store, cron), from either header. */
export function hasInternalSecret(req: Request): boolean {
  const secret = process.env.INTERNAL_API_SECRET;
  if (!secret) return false;
  const given = req.headers.get("x-gateway-secret") ?? req.headers.get("x-internal-secret") ?? "";
  return given !== "" && safeEqual(given, secret);
}

export function bearer(req: Request): string | null {
  const h = req.headers.get("authorization") ?? "";
  const m = h.match(/^Bearer\s+(.+)$/i);
  return m ? m[1].trim() : null;
}

/** A signed-in merchant (dashboard / same-site browser calls). */
export async function sessionCtx(): Promise<SupplyCtx | null> {
  const r = await loadAppContext();
  if (!r.ok) return null;
  return {
    merchantId: r.context.tenant.id,
    source: "dashboard",
    actor: "owner",
    role: r.context.role,
    actorName: r.context.user.email,
  };
}

/** A merchant API key (other apps, agents). Never an owner. */
export async function apiKeyCtx(req: Request): Promise<SupplyCtx | null> {
  const key = bearer(req);
  if (!key) return null;
  const resolved = await resolveApiKey(key);
  if (!resolved) return null;
  return { merchantId: resolved.merchantId, source: "api", actor: "agent", actorName: `API key ${key.slice(0, 12)}…` };
}

/** Session or API key, else a 401 Response (thrown). */
export async function requireMerchant(req: Request): Promise<SupplyCtx> {
  if (bearer(req)) {
    const ctx = await apiKeyCtx(req);
    if (ctx) return ctx;
    throw json({ error: "Invalid or revoked API key" }, 401);
  }
  const ctx = await sessionCtx();
  if (ctx) return ctx;
  throw json({ error: "Sign in or send Authorization: Bearer <API key>" }, 401);
}

/** Wrap a route body: errors (and thrown Responses) become JSON answers. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (e) {
      return errorResponse(e);
    }
  };
}
