import "server-only";
import { prisma } from "@crackastore/db";
import { ROOT_DOMAIN } from "../config";
import { addTxtRecord, hostingerConfig, upsertCname, type HostingerConfig } from "./hostinger";
import { WAITING } from "./status";
import { addProjectDomain, recommendedCname, verifyProjectDomain, vercelConfig, type VercelConfig } from "./vercel";

/**
 * Automatic setup of a store's free address `<slug>.<ROOT_DOMAIN>`:
 *   1. add the host to the platform's Vercel project (Vercel serves it, issues TLS)
 *   2. add `<slug> CNAME <Vercel target>` in the root domain's Hostinger DNS zone
 *   3. if Vercel asks to verify ownership: add its TXT challenge at
 *      `_vercel.<ROOT_DOMAIN>` (append-only; each store has its own value) and
 *      ask Vercel to verify. DNS can take minutes, so "not seen yet" means
 *      waiting, and later checks (Settings page, /api/cron/domains) finish it.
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

/** Vercel has not verified the host yet; `message` says what we are waiting for. */
export class VerificationPending extends Error {}

/** Run every step for `host`. Each is safe to repeat, so a retry just runs it again. */
export async function setUpSubdomain(host: string, p: ProvisionProviders): Promise<void> {
  const label = labelFor(host, p.rootDomain);
  let target = p.cnameTarget;
  let pending: Awaited<ReturnType<typeof addProjectDomain>> | null = null;
  if (p.vercel) {
    const state = await addProjectDomain(p.vercel, host);
    if (!state.verified) pending = state;
    target ??= (await recommendedCname(p.vercel, host).catch(() => null)) ?? undefined;
  }
  if (p.hostinger) await upsertCname(p.hostinger, p.rootDomain, label, target ?? DEFAULT_CNAME_TARGET);
  if (!pending || !p.vercel) return;

  const txt = pending.verification.filter((c) => c.type.toUpperCase() === "TXT");
  if (!p.hostinger) {
    const want = txt.map((c) => `TXT ${c.domain} = ${c.value}`).join("; ") || "a verification record";
    throw new VerificationPending(`Vercel needs ${want} (add it to DNS, then try again)`);
  }
  // Challenges sit at _vercel.<apex>: a label in our root zone.
  for (const c of txt) await addTxtRecord(p.hostinger, p.rootDomain, labelFor(c.domain.toLowerCase(), p.rootDomain), c.value);
  if (!(await verifyProjectDomain(p.vercel, host))) {
    throw new VerificationPending("Vercel is checking the DNS verification record. This usually takes a few minutes.");
  }
}

/** Short, safe-to-show reason (no tokens or response bodies beyond the provider's message). */
const reason = (e: unknown) => (e instanceof Error ? e.message : "Unknown error").slice(0, 300);

/**
 * Set up a platform domain row and record the outcome: live on success;
 * otherwise a note (waiting for verification, or the error) is saved and the
 * address stays "Setting up" so it can be checked again.
 */
export async function provisionPlatformDomain(
  domainId: string,
  p: ProvisionProviders = providersFromEnv(),
): Promise<{ ok: boolean; waiting?: boolean; error?: string }> {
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
    const waiting = e instanceof VerificationPending;
    const error = waiting ? `${WAITING}${reason(e)}` : reason(e);
    if (!waiting) console.error(JSON.stringify({ event: "domain_provision_failed", host: domain.host, error }));
    await db.domain.update({ where: { id: domainId }, data: { checkedAt: new Date(), provisionError: error } });
    return { ok: false, waiting, error };
  }
}

/**
 * Re-check platform addresses still setting up (for /api/cron/domains).
 * Oldest check first, a few per run: Hostinger allows 90 requests a minute.
 */
export async function recheckPendingDomains(limit = 10, p: ProvisionProviders = providersFromEnv()) {
  if (!provisioningEnabled(p)) return { checked: 0, live: 0 };
  const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
  const rows = await prisma().domain.findMany({
    where: { kind: "platform", status: "pending_dns", createdAt: { gte: since } },
    orderBy: { checkedAt: { sort: "asc", nulls: "first" } },
    take: limit,
    select: { id: true, host: true },
  });
  const live: string[] = [];
  for (const row of rows) if ((await provisionPlatformDomain(row.id, p)).ok) live.push(row.host);
  return { checked: rows.length, live: live.length, hosts: live };
}
