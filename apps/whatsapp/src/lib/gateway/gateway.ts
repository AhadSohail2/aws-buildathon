import "server-only";

import { timingSafeEqual } from "node:crypto";
import { appUrl } from "@crackastore/auth/urls";
import { withTenant, type Prisma } from "@crackastore/db";
import { sendTextMessage } from "@/lib/whatsapp/message-service";
import { whatsappLog } from "@/lib/whatsapp/logger";
import { normalizePhone } from "@/lib/whatsapp/phone";

/**
 * The WhatsApp gateway for other apps (Supply Chain today). Apps never talk
 * to Evolution directly: they POST /api/gateway/messages here, and replies
 * on a chat an app last wrote to are forwarded back to that app.
 */

export type GatewayButton = { id: string; title: string };
export type GatewayContext = { app: string; flow?: string; refId?: string };
export type GatewayMessage = {
  merchantId: string;
  to: string;
  text: string;
  buttons?: GatewayButton[];
  context: GatewayContext;
  requiresApproval?: boolean;
};

/** Apps that may route replies, and where their inbound endpoint lives. */
const APP_INBOUND: Record<string, () => string> = {
  supply: () => `${appUrl("supplyChain")}/api/supply/inbound`,
};
const APP_APPROVALS: Record<string, (id: string) => string> = {
  supply: (id) => `${appUrl("supplyChain")}/api/supply/approvals/${encodeURIComponent(id)}/decide`,
};
const ROUTE_TTL_MS = 14 * 24 * 3600_000;

export function hasGatewaySecret(req: Request): boolean {
  const secret = process.env.INTERNAL_API_SECRET;
  const given = req.headers.get("x-gateway-secret") ?? "";
  if (!secret || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function parseGatewayMessage(body: unknown): GatewayMessage {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() && v.length <= max ? v.trim() : null);
  const merchantId = str(b.merchantId, 64);
  const to = str(b.to, 40);
  const text = str(b.text, 4000);
  const ctx = (b.context && typeof b.context === "object" ? b.context : {}) as Record<string, unknown>;
  const app = str(ctx.app, 40);
  if (!merchantId || !to || !text || !app) throw new GatewayInputError("merchantId, to, text and context.app are required");
  if (!APP_INBOUND[app]) throw new GatewayInputError(`Unknown app "${app}"`);
  const buttons = Array.isArray(b.buttons)
    ? b.buttons
        .slice(0, 3)
        .map((x) => x as Record<string, unknown>)
        .map((x) => ({ id: str(x.id, 128) ?? "", title: str(x.title, 40) ?? "" }))
        .filter((x) => x.id && x.title)
    : undefined;
  return {
    merchantId,
    to,
    text,
    buttons: buttons?.length ? buttons : undefined,
    context: { app, flow: str(ctx.flow, 40) ?? undefined, refId: str(ctx.refId, 64) ?? undefined },
    requiresApproval: b.requiresApproval === true,
  };
}

export class GatewayInputError extends Error {}

/**
 * Evolution's plain-text send works on every WhatsApp account, so buttons go
 * out as a numbered list: the reply "1" means the first button.
 */
export function withButtonText(text: string, buttons?: GatewayButton[]): string {
  if (!buttons?.length) return text;
  return `${text}\n\n${buttons.map((b, i) => `${i + 1} = ${b.title}`).join("\n")}`;
}

export async function sendGatewayMessage(msg: GatewayMessage) {
  const { message } = await sendTextMessage({
    tenantId: msg.merchantId,
    to: msg.to,
    text: withButtonText(msg.text, msg.buttons),
  });
  // Route the next reply on this chat to the app. Plain notifications keep
  // whatever routing the chat already had (e.g. a pending approval).
  if (message && msg.context.flow !== "notify") {
    const routeContext: Prisma.InputJsonValue = {
      app: msg.context.app,
      flow: msg.context.flow ?? null,
      refId: msg.context.refId ?? null,
      buttons: (msg.buttons ?? []).map((b) => b.id),
    };
    await withTenant(msg.merchantId, (tx) =>
      tx.chatSession.update({
        where: { id: message.sessionId },
        data: { routeApp: msg.context.app, routeContext, routedAt: new Date() },
      }),
    );
  }
  return { messageId: message?.evolutionMessageId ?? message?.id ?? null };
}

type Route = { app: string; flow: string | null; refId: string | null; buttons: string[] };

function readRoute(session: { routeApp: string | null; routeContext: unknown; routedAt: Date | null }): Route | null {
  if (!session.routeApp || !session.routedAt) return null;
  if (Date.now() - session.routedAt.getTime() > ROUTE_TTL_MS) return null;
  const c = (session.routeContext ?? {}) as Record<string, unknown>;
  return {
    app: session.routeApp,
    flow: typeof c.flow === "string" ? c.flow : null,
    refId: typeof c.refId === "string" ? c.refId : null,
    buttons: Array.isArray(c.buttons) ? c.buttons.filter((x): x is string => typeof x === "string") : [],
  };
}

/** "1", "approve", "approve:<id>", "haan", "ji" → approve; "2", "reject", "nahi" → reject. */
export function readDecision(text: string, buttons: string[]): { decision: "approve" | "reject"; approvalId?: string } | null {
  const t = text.trim().toLowerCase();
  const tagged = t.match(/^(approve|reject):([a-z0-9]+)$/);
  if (tagged) return { decision: tagged[1] as "approve" | "reject", approvalId: tagged[2] };
  const n = Number(t);
  if (Number.isInteger(n) && n >= 1 && n <= buttons.length) {
    const m = buttons[n - 1].match(/^(approve|reject):(.+)$/);
    if (m) return { decision: m[1] as "approve" | "reject", approvalId: m[2] };
  }
  if (/^(approve|approved|yes|haan|han|ji|ok|theek hai|منظور|جی|ہاں)\b/.test(t)) return { decision: "approve" };
  if (/^(reject|rejected|no|nahi|nahin|na|نہیں|مسترد)\b/.test(t)) return { decision: "reject" };
  return null;
}

async function post(url: string, body: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", "x-gateway-secret": process.env.INTERNAL_API_SECRET ?? "" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: res.ok, status: res.status, data };
}

/**
 * An inbound text on a chat an app last wrote to. Returns true when an app
 * took the message (so the default auto-reply is skipped).
 */
export async function routeInbound(input: {
  tenantId: string;
  sessionId: string;
  phone: string;
  text: string;
  messageId: string | null;
  receivedAt: Date;
}): Promise<boolean> {
  if (!process.env.INTERNAL_API_SECRET) return false;
  const session = await withTenant(input.tenantId, (tx) =>
    tx.chatSession.findUnique({
      where: { id: input.sessionId },
      select: { routeApp: true, routeContext: true, routedAt: true },
    }),
  );
  const route = session ? readRoute(session) : null;
  if (!route || !APP_INBOUND[route.app]) return false;

  try {
    if (route.flow === "approval") {
      const d = readDecision(input.text, route.buttons);
      const approvalId = d?.approvalId ?? route.refId;
      if (!d || !approvalId) {
        await reply(input.tenantId, input.phone, "Reply 1 to approve or 2 to reject.");
        return true;
      }
      const r = await post(APP_APPROVALS[route.app](approvalId), {
        decision: d.decision,
        merchantId: input.tenantId,
        decidedBy: "Owner (WhatsApp)",
      });
      const done = d.decision === "approve" ? "Approved. Sending now." : "Rejected. Nothing will be sent.";
      const text = r.ok ? done : r.status === 409 ? "That request was already handled." : "Could not record that. Please use the dashboard.";
      await reply(input.tenantId, input.phone, text);
      whatsappLog.info("gateway.approval_forwarded", { app: route.app, status: r.status });
      return true;
    }

    const r = await post(APP_INBOUND[route.app](), {
      merchantId: input.tenantId,
      from: normalizePhone(input.phone),
      text: input.text,
      messageId: input.messageId ?? `${input.sessionId}-${input.receivedAt.getTime()}`,
      context: { app: route.app, flow: route.flow ?? undefined, refId: route.refId ?? undefined },
      receivedAt: input.receivedAt.toISOString(),
    });
    whatsappLog.info("gateway.inbound_forwarded", { app: route.app, flow: route.flow, status: r.status });
    return r.ok;
  } catch (error) {
    whatsappLog.error("gateway.forward_failed", {
      app: route.app,
      error: error instanceof Error ? error.message : String(error),
    });
    return false;
  }
}

async function reply(tenantId: string, phone: string, text: string) {
  try {
    await sendTextMessage({ tenantId, to: phone, text });
  } catch (error) {
    whatsappLog.error("gateway.reply_failed", { error: error instanceof Error ? error.message : String(error) });
  }
}
