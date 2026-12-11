/**
 * Merchant API keys for other apps and AI agents (MCP, REST). The key is
 * shown once; only its SHA-256 hash is stored. A key can create drafts and
 * approval requests, never approve them.
 */
import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@crackastore/db";
import { db, notFound, type SupplyCtx } from "./context";
import { logEvent } from "./events";
import { apiKeyInput } from "./schemas";

export const KEY_PREFIX = "ck_live_";

export function hashKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

export async function createApiKey(ctx: SupplyCtx, input: unknown) {
  const { name } = apiKeyInput.parse(input);
  const key = KEY_PREFIX + randomBytes(24).toString("base64url");
  const row = await db(ctx, async (tx) => {
    const created = await tx.apiKey.create({
      data: {
        tenantId: ctx.merchantId,
        name,
        prefix: key.slice(0, KEY_PREFIX.length + 4),
        keyHash: hashKey(key),
        createdBy: ctx.actorName ?? null,
      },
    });
    await logEvent(tx, ctx, { kind: "api_key_created", message: `Created API key "${name}"` });
    return created;
  });
  return { key, apiKey: { id: row.id, name: row.name, prefix: row.prefix, createdAt: row.createdAt } };
}

export async function listApiKeys(ctx: SupplyCtx) {
  return db(ctx, (tx) =>
    tx.apiKey.findMany({
      orderBy: [{ revokedAt: { sort: "asc", nulls: "first" } }, { createdAt: "desc" }],
      select: { id: true, name: true, prefix: true, scopes: true, lastUsedAt: true, revokedAt: true, createdAt: true, createdBy: true },
    }),
  );
}

export async function revokeApiKey(ctx: SupplyCtx, keyId: string) {
  return db(ctx, async (tx) => {
    const key = await tx.apiKey.findUnique({ where: { id: keyId } });
    if (!key) throw notFound("API key");
    if (key.revokedAt) return key;
    const updated = await tx.apiKey.update({ where: { id: keyId }, data: { revokedAt: new Date() } });
    await logEvent(tx, ctx, { kind: "api_key_revoked", message: `Revoked API key "${key.name}"` });
    return updated;
  });
}

export interface ResolvedKey {
  merchantId: string;
  keyId: string;
  scopes: string[];
}

/** Bearer key → merchant. Null for a missing, unknown or revoked key. */
export async function resolveApiKey(key: string | null | undefined): Promise<ResolvedKey | null> {
  if (!key || !key.startsWith(KEY_PREFIX) || key.length > 200) return null;
  const rows = await prisma().$queryRaw<{ tenant_id: string; key_id: string; scopes: string[] }[]>`
    SELECT tenant_id, key_id, scopes FROM api_key_tenant(${hashKey(key)})`;
  const row = rows[0];
  if (!row) return null;
  // Best effort; a failed timestamp never blocks the request.
  db({ merchantId: row.tenant_id }, (tx) => tx.apiKey.update({ where: { id: row.key_id }, data: { lastUsedAt: new Date() } })).catch(
    () => {},
  );
  return { merchantId: row.tenant_id, keyId: row.key_id, scopes: row.scopes };
}
