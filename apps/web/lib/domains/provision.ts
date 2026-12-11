import "server-only";
import { prisma } from "@crackastore/db";
import { ROOT_DOMAIN } from "../config";
import { hostingerConfig, upsertCname, type HostingerConfig } from "./hostinger";
import { addProjectDomain, recommendedCname, vercelConfig, type VercelConfig } from "./vercel";

/**
 * Automatic setup of a store's free address `<slug>.<ROOT_DOMAIN>`:
 *   1. add the host to the platform's Vercel project (Vercel serves it, issues TLS)
 *   2. add `<slug> CNAME <Vercel target>` in the root domain's Hostinger DNS zone
 *
 * Without VERCEL_* / HOSTINGER_API_TOKEN (local development) nothing is called
 * and the address is live at once, as before.
 */

/** Used when Vercel does not return a recommended CNAME. */
const DEFAULT_CNAME_TARGET = "cname.vercel-dns.com";

export interface ProvisionProviders {
  vercel: VercelConfig | null;
  hostinger: HostingerConfig | null;
  rootDomain: string;
  cnameTarget?: string;
}

export function providersFromEnv(env: Record<string, string | undefined> = process.env): ProvisionProviders {
  return {
    vercel: vercelConfig(env),
    hostinger: hostingerConfig(env),
    rootDomain: ROOT_DOMAIN,
    cnameTarget: env.STORE_CNAME_TARGET?.trim() || undefined,
  };
}

/** True when new platform addresses need setting up before they go live. */
export const provisioningEnabled = (p: ProvisionProviders = providersFromEnv()) => Boolean(p.vercel || p.hostinger);

/** The DNS label for `host` inside the root zone ("shop" for shop.crackastore.com). */
export function labelFor(host: string, rootDomain: string): string {
  const suffix = `.${rootDomain}`;
  const label = host.endsWith(suffix) ? host.slice(0, -suffix.length) : "";
  if (!label || label.includes(".")) throw new Error(`${host} is not a direct subdomain of ${rootDomain}`);
  return label;
}

/** Run both steps for `host`. Each is safe to repeat, so a retry just runs it again. */
export async function setUpSubdomain(host: string, p: ProvisionProviders): Promise<void> {
  const label = labelFor(host, p.rootDomain);
  let target = p.cnameTarget;
  if (p.vercel) {
    await addProjectDomain(p.vercel, host);
    target ??= (await recommendedCname(p.vercel, host).catch(() => null)) ?? undefined;
  }
  if (p.hostinger) await upsertCname(p.hostinger, p.rootDomain, label, target ?? DEFAULT_CNAME_TARGET);
}

/** Short, safe-to-show reason (no tokens or response bodies beyond the provider's message). */
const reason = (e: unknown) => (e instanceof Error ? e.message : "Unknown error").slice(0, 300);

/**
 * Set up a platform domain row and record the outcome: live on success, or
 * the error (kept waiting) so the owner can retry from Settings.
 */
export async function provisionPlatformDomain(domainId: string, p: ProvisionProviders = providersFromEnv()): Promise<{ ok: boolean; error?: string }> {
  const db = prisma();
  const domain = await db.domain.findUnique({ where: { id: domainId }, select: { host: true, kind: true } });
  if (!domain || domain.kind !== "platform") return { ok: false, error: "Domain not found" };
  try {
    await setUpSubdomain(domain.host, p);
    const now = new Date();
    await db.domain.update({
      where: { id: domainId },
      data: { status: "live", verifiedAt: now, checkedAt: now, provisionedAt: now, provisionError: null },
    });
    return { ok: true };
  } catch (e) {
    const error = reason(e);
    console.error(JSON.stringify({ event: "domain_provision_failed", host: domain.host, error }));
    await db.domain.update({ where: { id: domainId }, data: { checkedAt: new Date(), provisionError: error } });
    return { ok: false, error };
  }
}
