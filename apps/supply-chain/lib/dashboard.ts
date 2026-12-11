import "server-only";

import type { PillTone } from "@crackastore/ui";
import { requireSupplyChainContext } from "@/lib/auth";
import type { SupplyCtx } from "@/lib/supply/context";

/** The signed-in merchant as a service-layer context. Call inside <Suspense>. */
export async function dashboardCtx(path: string): Promise<SupplyCtx & { storeName: string; email: string }> {
  const { user, tenant, role } = await requireSupplyChainContext(path);
  return {
    merchantId: tenant.id,
    source: "dashboard",
    actor: "owner",
    role,
    actorName: user.email,
    storeName: tenant.name,
    email: user.email,
  };
}

const LABELS: Record<string, string> = {
  draft: "Draft",
  awaiting_approval: "Waiting for approval",
  sent: "Sent",
  collecting: "Collecting quotes",
  negotiating: "Negotiating",
  ready_for_decision: "Ready to decide",
  ordered: "Ordered",
  cancelled: "Cancelled",
  pending: "Not sent",
  requested: "Asked",
  clarifying: "Clarifying",
  quoted: "Quoted",
  final: "Final price",
  declined: "Declined",
  no_reply: "No reply",
  flagged: "Needs you",
  approved: "Approved",
  sent_po: "Sent",
  confirmed_by_supplier: "Confirmed",
  shipped: "Shipped",
  received: "Received",
  rejected: "Rejected",
  simulated: "Simulated",
  failed: "Failed",
};

const TONES: Record<string, PillTone> = {
  awaiting_approval: "gold",
  pending: "neutral",
  draft: "neutral",
  sent: "blue",
  requested: "blue",
  collecting: "blue",
  negotiating: "gold",
  clarifying: "gold",
  quoted: "blue",
  ready_for_decision: "green",
  final: "green",
  ordered: "green",
  approved: "green",
  confirmed_by_supplier: "green",
  shipped: "blue",
  received: "green",
  declined: "red",
  no_reply: "neutral",
  flagged: "red",
  cancelled: "neutral",
  rejected: "red",
  failed: "red",
  simulated: "neutral",
};

export const statusLabel = (s: string) => LABELS[s] ?? s.replaceAll("_", " ");
export const statusTone = (s: string): PillTone => TONES[s] ?? "neutral";

const pk = new Intl.DateTimeFormat("en-PK", { timeZone: "Asia/Karachi", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const pkDay = new Intl.DateTimeFormat("en-PK", { timeZone: "Asia/Karachi", day: "numeric", month: "short", year: "numeric" });
export const when = (d: Date | null | undefined) => (d ? pk.format(d) : "—");
export const day = (d: Date | null | undefined) => (d ? pkDay.format(d) : "—");

export function timeLeft(ms: number | null): string | null {
  if (ms == null) return null;
  if (ms <= 0) return "closing now";
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  if (m >= 60) return `${Math.floor(m / 60)}h ${m % 60}m left`;
  return `${m}:${String(s).padStart(2, "0")} left`;
}

export const languageLabel: Record<string, string> = { urdu: "Urdu", roman_urdu: "Roman Urdu", english: "English" };
