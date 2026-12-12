import type { ChatSessionRoleFilter } from "@crackastore/gateway";

export const CHATS_PER_PAGE = 25;

/** Short last-message label for the chats table (safe for server or client). */
export function previewMessage(body: string | null | undefined, messageType: string): string {
  const text = body?.trim();
  if (text) return text.length > 80 ? `${text.slice(0, 77)}…` : text;
  if (messageType && messageType !== "text") return `(${messageType})`;
  return "—";
}

export const CHAT_VIEWS: Array<{ id: ChatSessionRoleFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "customer", label: "Customers" },
  { id: "admin", label: "Admin" },
];

export interface WhatsAppQuery {
  view: ChatSessionRoleFilter;
  q?: string;
  page: number;
}

type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export function parseWhatsAppQuery(sp: Params): WhatsAppQuery {
  const view = one(sp.view);
  const q = one(sp.q)?.trim().slice(0, 100);
  const page = Number(one(sp.page));
  return {
    view: CHAT_VIEWS.some((v) => v.id === view) ? (view as ChatSessionRoleFilter) : "all",
    q: q || undefined,
    page: Number.isInteger(page) && page > 1 ? page : 1,
  };
}

export function whatsappHref(query: WhatsAppQuery, patch: Partial<WhatsAppQuery> = {}): string {
  const next = { ...query, ...patch, ...("page" in patch ? {} : { page: 1 }) };
  const p = new URLSearchParams();
  if (next.view !== "all") p.set("view", next.view);
  if (next.q) p.set("q", next.q);
  if (next.page > 1) p.set("page", String(next.page));
  const s = p.toString();
  return s ? `/admin/whatsapp?${s}` : "/admin/whatsapp";
}

export function chatHref(sessionId: string, query?: WhatsAppQuery): string {
  const base = `/admin/whatsapp/chats/${sessionId}`;
  if (!query) return base;
  const p = new URLSearchParams();
  if (query.view !== "all") p.set("fromView", query.view);
  if (query.q) p.set("fromQ", query.q);
  if (query.page > 1) p.set("fromPage", String(query.page));
  const s = p.toString();
  return s ? `${base}?${s}` : base;
}

/** Rebuild the chats inbox URL from `fromView` / `fromQ` / `fromPage` on the detail page. */
export function chatsBackHref(sp: Params): string {
  const view = one(sp.fromView);
  const q = one(sp.fromQ)?.trim().slice(0, 100);
  const page = Number(one(sp.fromPage));
  return whatsappHref({
    view: CHAT_VIEWS.some((v) => v.id === view) ? (view as ChatSessionRoleFilter) : "all",
    q: q || undefined,
    page: Number.isInteger(page) && page > 1 ? page : 1,
  });
}
