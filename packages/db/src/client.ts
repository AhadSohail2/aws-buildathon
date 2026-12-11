import { PrismaPg } from "@prisma/adapter-pg";
import { attachDatabasePool } from "@vercel/functions";
import { Pool } from "pg";
import { PrismaClient, type Prisma } from "./generated/client";

export type Tx = Prisma.TransactionClient;

/**
 * Small per-process pools: Next builds prerender with several workers and
 * production runs several instances, all sharing Postgres's connection cap.
 */
function createClient(url: string) {
  const building = process.env.NEXT_PHASE === "phase-production-build";
  const max = Number(process.env.DATABASE_POOL_MAX ?? 5);
  // Remote databases (Neon) refuse unencrypted logins: use TLS even when the
  // URL has no sslmode. Local Postgres (Docker) stays plain.
  const local = /@(localhost|127\.0\.0\.1|\[::1\]|postgres|db)(:\d+)?\//.test(url);
  const ssl = local || /[?&]sslmode=disable/.test(url) ? undefined : true;
  const pool = new Pool({ connectionString: url, ssl, max, idleTimeoutMillis: 5_000, keepAlive: true });
  // The database (e.g. Neon) may close an idle connection; drop it instead of crashing the process.
  pool.on("error", (e) => console.warn("database pool: idle connection closed", e.message));
  // On Vercel, close idle connections before the function is frozen, so a
  // thawed function never reuses a socket the database already closed.
  if (process.env.VERCEL && !building) attachDatabasePool(pool);
  return new PrismaClient({ adapter: new PrismaPg(pool) });
}

const globalForPrisma = globalThis as unknown as { crackastorePrisma?: PrismaClient };

/**
 * App client — connects as `crackastore_app`, so RLS applies. Reuse one
 * instance across hot reloads in development.
 */
export function prisma(): PrismaClient {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  globalForPrisma.crackastorePrisma ??= createClient(url);
  return globalForPrisma.crackastorePrisma;
}

/** A separate client for a given URL (tests, seed). Caller disconnects. */
export function createPrisma(url: string): PrismaClient {
  return createClient(url);
}

/**
 * Run `fn` with row-level security scoped to one tenant. The setting is
 * transaction-local, so a pooled connection never leaks it to the next
 * request. Every query on tenant data must go through here.
 */
export async function withTenant<T>(
  tenantId: string,
  fn: (tx: Tx) => Promise<T>,
  client: PrismaClient = prisma(),
  options?: { timeout?: number; maxWait?: number },
): Promise<T> {
  if (!tenantId) throw new Error("withTenant: tenantId is required");
  return client.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
    return fn(tx);
    // A remote database (Neon) adds round-trip latency and may need to wake
    // up, so allow longer than Prisma's 2s/5s defaults.
  }, { maxWait: 10_000, timeout: 20_000, ...options });
}
