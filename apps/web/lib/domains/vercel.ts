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

/** A DNS record Vercel wants before it serves the host (TXT at _vercel.<apex>). */
export interface VerificationChallenge {
  type: string;
  domain: string;
  value: string;
  reason?: string;
}

/** The host as the project sees it: verified, or the challenges still to pass. */
export interface ProjectDomain {
  verified: boolean;
  verification: VerificationChallenge[];
}

// Vercel's examples show "false" as a string, its schema a boolean: accept both.
const truthy = (v: unknown) => v === true || v === "true";

async function projectDomain(res: Response): Promise<ProjectDomain> {
  const j = (await res.json().catch(() => ({}))) as { verified?: unknown; verification?: VerificationChallenge[] };
  return { verified: truthy(j.verified), verification: Array.isArray(j.verification) ? j.verification : [] };
}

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

async function errorBody(res: Response): Promise<{ code?: string; message: string }> {
  try {
    const j = (await res.json()) as { error?: { code?: string; message?: string } };
    return { code: j.error?.code, message: j.error?.message ?? j.error?.code ?? `HTTP ${res.status}` };
  } catch {
    return { message: `HTTP ${res.status}` };
  }
}

const errorText = async (res: Response) => (await errorBody(res)).message;

/**
 * Add `host` to the project and say whether Vercel still needs it verified.
 * Safe to call again: a host already on this project returns its current
 * state; one on another project throws DomainTakenError.
 */
export async function addProjectDomain(cfg: VercelConfig, host: string): Promise<ProjectDomain> {
  const project = encodeURIComponent(cfg.projectId);
  const res = await call(cfg, "POST", `/v10/projects/${project}/domains`, { name: host });
  if (res.ok) return projectDomain(res);
  if (res.status === 409) {
    // 409 covers both "already on this project" and "on another project".
    const mine = await call(cfg, "GET", `/v9/projects/${project}/domains/${encodeURIComponent(host)}`);
    if (mine.ok) return projectDomain(mine);
    throw new DomainTakenError(`${host} is already used by another Vercel project`);
  }
  throw new Error(`Vercel could not add ${host}: ${await errorText(res)}`);
}

/** Vercel has not seen the TXT record yet (DNS still spreading): try again later. */
const NOT_YET = new Set(["missing_txt_record", "incorrect_txt_record"]);

/**
 * Ask Vercel to check the TXT challenge. True once verified; false while the
 * record is not visible yet. Throws when the domain belongs to someone else.
 */
export async function verifyProjectDomain(cfg: VercelConfig, host: string): Promise<boolean> {
  const res = await call(cfg, "POST", `/v9/projects/${encodeURIComponent(cfg.projectId)}/domains/${encodeURIComponent(host)}/verify`);
  if (res.ok) return (await projectDomain(res)).verified;
  const err = await errorBody(res);
  if (res.status === 400 && err.code && NOT_YET.has(err.code)) return false;
  if (err.code === "existing_project_domain" || err.code === "invalid_project" || err.code === "txt_on_another_project") {
    throw new DomainTakenError(`${host} is verified for another Vercel project (${err.code})`);
  }
  throw new Error(`Vercel could not verify ${host}: ${err.message}`);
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
