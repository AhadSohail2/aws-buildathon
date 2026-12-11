import { withTenant, type Tx } from "@crackastore/db";

/** Where a call came from; written to every event. */
export type SupplySource = "dashboard" | "api" | "mcp" | "gateway" | "store" | "cron" | "system";

/**
 * Every service function takes one of these. merchantId is the platform's
 * tenant id; all reads and writes run under row-level security for it.
 */
export interface SupplyCtx {
  merchantId: string;
  source: SupplySource;
  /** owner: a signed-in merchant, or the owner tapping a WhatsApp button. */
  actor: "owner" | "agent" | "system";
  /** Shown on approvals and the timeline (email, "WhatsApp", key name…). */
  actorName?: string | null;
  /** Membership role of a signed-in user. Only owners approve. */
  role?: "owner" | "staff";
}

export function db<T>(ctx: Pick<SupplyCtx, "merchantId">, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return withTenant(ctx.merchantId, fn);
}

/** A rule was broken (bad state, missing record). Routes map it to 4xx. */
export class SupplyError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 403 | 404 | 409 = 400,
    readonly code = "bad_request",
  ) {
    super(message);
    this.name = "SupplyError";
  }
}

export const notFound = (what: string) => new SupplyError(`${what} not found`, 404, "not_found");
