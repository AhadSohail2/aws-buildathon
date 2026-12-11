/**
 * Vercel REST API: attach a store's host to the platform's Vercel project so
 * Vercel serves it and issues its TLS certificate.
 *
 * Env: VERCEL_API_TOKEN, VERCEL_PROJECT_ID, optional VERCEL_TEAM_ID.
 */

const API = "https://api.vercel.com";
const TIMEOUT_MS = 10_000;

export interface VercelConfig {
  token: string;
  projectId: string;
  teamId?: string;
}

export function vercelConfig(env: Record<string, string | undefined> = process.env): VercelConfig | null {
  const token = env.VERCEL_API_TOKEN?.trim();
  const projectId = env.VERCEL_PROJECT_ID?.trim();
  if (!token || !projectId) return null;
  return { token, projectId, teamId: env.VERCEL_TEAM_ID?.trim() || undefined };
}

/** The host is already on a different Vercel project or account. */
export class DomainTakenError extends Error {}

function url(cfg: VercelConfig, path: string, extra: Record<string, string> = {}) {
  const u = new URL(path, API);
  if (cfg.teamId) u.searchParams.set("teamId", cfg.teamId);
  for (const [k, v] of Object.entries(extra)) u.searchParams.set(k, v);
  return u.toString();
}

async function call(cfg: VercelConfig, method: string, path: string, body?: unknown, query?: Record<string, string>) {
  return fetch(url(cfg, path, query), {
    method,
    headers: { authorization: `Bearer ${cfg.token}`, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

async function errorText(res: Response): Promise<string> {
  try {
    const j = (await res.json()) as { error?: { code?: string; message?: string } };
    return j.error?.message ?? j.error?.code ?? `HTTP ${res.status}`;
  } catch {
    return `HTTP ${res.status}`;
  }
}

/**
 * Add `host` to the project. Safe to call again: a host already on this
 * project counts as success; one on another project throws DomainTakenError.
 */
export async function addProjectDomain(cfg: VercelConfig, host: string): Promise<void> {
  const project = encodeURIComponent(cfg.projectId);
  const res = await call(cfg, "POST", `/v10/projects/${project}/domains`, { name: host });
  if (res.ok) return;
  if (res.status === 409) {
    // 409 covers both "already on this project" and "on another project".
    const mine = await call(cfg, "GET", `/v9/projects/${project}/domains/${encodeURIComponent(host)}`);
    if (mine.ok) return;
    throw new DomainTakenError(`${host} is already used by another Vercel project`);
  }
  throw new Error(`Vercel could not add ${host}: ${await errorText(res)}`);
}

/** Remove `host` from the project (missing counts as removed). */
export async function removeProjectDomain(cfg: VercelConfig, host: string): Promise<void> {
  const res = await call(cfg, "DELETE", `/v9/projects/${encodeURIComponent(cfg.projectId)}/domains/${encodeURIComponent(host)}`);
  if (res.ok || res.status === 404) return;
  throw new Error(`Vercel could not remove ${host}: ${await errorText(res)}`);
}

/** Vercel's preferred CNAME target for `host` (rank 1), or null if it gives none. */
export async function recommendedCname(cfg: VercelConfig, host: string): Promise<string | null> {
  const res = await call(cfg, "GET", `/v6/domains/${encodeURIComponent(host)}/config`, undefined, { projectIdOrName: cfg.projectId });
  if (!res.ok) return null;
  const j = (await res.json()) as { recommendedCNAME?: Array<{ rank: number; value: string }> };
  const best = [...(j.recommendedCNAME ?? [])].sort((a, b) => a.rank - b.rank)[0]?.value;
  return best ? best.replace(/\.$/, "").toLowerCase() : null;
}
