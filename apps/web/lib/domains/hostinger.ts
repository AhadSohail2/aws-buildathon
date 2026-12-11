/**
 * Hostinger DNS API: point `<slug>.<ROOT_DOMAIN>` at Vercel with a CNAME in
 * the root domain's zone (the root domain's DNS is hosted at Hostinger).
 *
 * Env: HOSTINGER_API_TOKEN. Limit: 90 requests a minute per account.
 */

const API = "https://developers.hostinger.com";
const TIMEOUT_MS = 10_000;
const TTL = 300;

export interface HostingerConfig {
  token: string;
}

export function hostingerConfig(env: Record<string, string | undefined> = process.env): HostingerConfig | null {
  const token = env.HOSTINGER_API_TOKEN?.trim();
  return token ? { token } : null;
}

async function call(cfg: HostingerConfig, method: string, path: string, body: unknown) {
  return fetch(new URL(path, API), {
    method,
    headers: { authorization: `Bearer ${cfg.token}`, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

async function errorText(res: Response): Promise<string> {
  try {
    const j = (await res.json()) as { message?: string; errors?: Record<string, string[]> };
    const first = j.errors ? Object.values(j.errors).flat()[0] : undefined;
    return [j.message, first].filter(Boolean).join(": ") || `HTTP ${res.status}`;
  } catch {
    return `HTTP ${res.status}`;
  }
}

/** Fully qualified, as Hostinger's examples write record content. */
const fqdn = (target: string) => (target.endsWith(".") ? target : `${target}.`);

/**
 * Make `name` (a label inside `zone`, e.g. "noortextiles") a CNAME to
 * `target`. Adds the record; if Hostinger refuses (e.g. one already exists
 * from an earlier try), replaces the CNAME for that name instead, so calling
 * this again never leaves two values behind.
 */
export async function upsertCname(cfg: HostingerConfig, zone: string, name: string, target: string): Promise<void> {
  const path = `/api/dns/v1/zones/${encodeURIComponent(zone)}`;
  const content = fqdn(target);
  const added = await call(cfg, "POST", `${path}/records`, { name, type: "CNAME", content, ttl: TTL });
  if (added.ok) return;
  if (added.status !== 422) throw new Error(`Hostinger could not add the DNS record: ${await errorText(added)}`);

  const replaced = await call(cfg, "PUT", path, {
    overwrite: true,
    zone: [{ name, type: "CNAME", ttl: TTL, records: [{ content }] }],
  });
  if (!replaced.ok) throw new Error(`Hostinger could not set the DNS record: ${await errorText(replaced)}`);
}

/**
 * Add a TXT value at `name` (e.g. "_vercel"). Append-only, never overwrite:
 * every store's Vercel challenge lives at the same name with its own value,
 * so replacing would erase other stores' verification.
 * Returns false when Hostinger refuses with 422 (most likely the same value
 * is already there from an earlier try); Vercel's verify step then decides.
 */
export async function addTxtRecord(cfg: HostingerConfig, zone: string, name: string, value: string): Promise<boolean> {
  const res = await call(cfg, "POST", `/api/dns/v1/zones/${encodeURIComponent(zone)}/records`, { name, type: "TXT", content: value, ttl: TTL });
  if (res.ok) return true;
  if (res.status === 422) return false;
  throw new Error(`Hostinger could not add the TXT record: ${await errorText(res)}`);
}

/** Delete the CNAME for `name` (missing counts as deleted). */
export async function deleteCname(cfg: HostingerConfig, zone: string, name: string): Promise<void> {
  const res = await call(cfg, "DELETE", `/api/dns/v1/zones/${encodeURIComponent(zone)}`, { filters: [{ name, type: "CNAME" }] });
  if (res.ok || res.status === 404) return;
  throw new Error(`Hostinger could not delete the DNS record: ${await errorText(res)}`);
}
