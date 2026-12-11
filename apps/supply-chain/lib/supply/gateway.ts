/**
 * The only way this app sends WhatsApp messages: through the WhatsApp
 * gateway (apps/whatsapp), never Evolution API directly.
 *
 *   POST {gateway}/messages  { merchantId, to, text, buttons?, context, requiresApproval? }
 *
 * SUPPLY_WHATSAPP_MODE=simulate records messages without sending them (demo
 * without a connected phone). Every message is kept in supply_outbound_messages.
 */
import { appUrl } from "@crackastore/auth/urls";
import type { Prisma, Tx } from "@crackastore/db";
import { polishSupplierMessage } from "./ai";
import { db, type SupplyCtx } from "./context";
import { normalizePkPhone } from "./phone";

export type Flow = "rfq" | "negotiate" | "order" | "approval" | "notify";

export interface OutgoingMessage {
  to: string;
  text: string;
  flow: Flow;
  refId?: string | null;
  supplierId?: string | null;
  buttons?: { id: string; title: string }[];
  requiresApproval?: boolean;
}

export interface SendResult {
  status: "sent" | "simulated" | "failed";
  error?: string;
}

export function gatewayUrl(): string {
  return (process.env.WHATSAPP_GATEWAY_URL?.trim() || `${appUrl("whatsapp")}/api/gateway`).replace(/\/$/, "");
}

export function whatsappMode(): "gateway" | "simulate" {
  const mode = process.env.SUPPLY_WHATSAPP_MODE?.trim();
  if (mode === "gateway" || mode === "simulate") return mode;
  return process.env.INTERNAL_API_SECRET ? "gateway" : "simulate";
}

/** Send one message. Call outside a database transaction (it does HTTP). */
export async function sendWhatsApp(ctx: SupplyCtx, msg: OutgoingMessage): Promise<SendResult> {
  const to = normalizePkPhone(msg.to) ?? msg.to;
  let result: SendResult;
  let gatewayMessageId: string | null = null;

  // Demo suppliers have made-up numbers that may belong to real people:
  // never message them, even when sending for real.
  const demoSupplier = msg.supplierId
    ? Boolean(await db(ctx, (tx) => tx.supplier.findFirst({ where: { id: msg.supplierId!, isDemo: true }, select: { id: true } })))
    : false;

  if (whatsappMode() === "simulate" || demoSupplier) {
    result = { status: "simulated" };
  } else {
    try {
      const res = await fetch(`${gatewayUrl()}/messages`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-gateway-secret": process.env.INTERNAL_API_SECRET ?? "",
        },
        body: JSON.stringify({
          merchantId: ctx.merchantId,
          to,
          text: msg.text,
          buttons: msg.buttons,
          context: { app: "supply", flow: msg.flow, refId: msg.refId ?? undefined },
          requiresApproval: msg.requiresApproval ?? false,
        }),
        signal: AbortSignal.timeout(15_000),
      });
      const body = (await res.json().catch(() => ({}))) as { messageId?: string; error?: string };
      if (res.ok) {
        result = { status: "sent" };
        gatewayMessageId = body.messageId ?? null;
      } else {
        result = { status: "failed", error: body.error ?? `Gateway answered ${res.status}` };
      }
    } catch (e) {
      result = { status: "failed", error: e instanceof Error ? e.message : "Gateway unreachable" };
    }
  }

  await db(ctx, (tx) =>
    tx.supplyOutboundMessage.create({
      data: {
        tenantId: ctx.merchantId,
        toPhone: to,
        text: msg.text,
        buttons: (msg.buttons ?? undefined) as Prisma.InputJsonValue | undefined,
        flow: msg.flow,
        refId: msg.refId ?? null,
        supplierId: msg.supplierId ?? null,
        status: result.status,
        gatewayMessageId,
        error: result.error ?? null,
      },
    }),
  );
  return result;
}

/** The owner's WhatsApp number: the store's number, else the gateway's admin phone. */
export async function ownerPhone(tx: Tx, merchantId: string): Promise<string | null> {
  const tenant = await tx.tenant.findUnique({ where: { id: merchantId }, select: { whatsapp: true } });
  if (tenant?.whatsapp) return tenant.whatsapp;
  const instance = await tx.whatsAppInstance.findFirst({ select: { adminPhone: true } });
  return instance?.adminPhone ?? null;
}

export async function storeName(tx: Tx, merchantId: string): Promise<string> {
  const tenant = await tx.tenant.findUnique({ where: { id: merchantId }, select: { name: true } });
  return tenant?.name ?? "Our store";
}

/** Send messages collected during a transaction, once it has committed. */
export async function flush(ctx: SupplyCtx, outbox: OutgoingMessage[]): Promise<SendResult[]> {
  // Supplier messages get a natural AI rewrite (numbers checked); owner messages stay as written.
  const ready = await Promise.all(
    outbox.map(async (msg) => (msg.supplierId ? { ...msg, text: await polishSupplierMessage(msg.text) } : msg)),
  );
  const results: SendResult[] = [];
  for (const msg of ready) results.push(await sendWhatsApp(ctx, msg));
  return results;
}

/** A message to the store owner, or null when no owner number is known. */
export async function toOwner(
  tx: Tx,
  ctx: SupplyCtx,
  msg: Omit<OutgoingMessage, "to">,
): Promise<OutgoingMessage | null> {
  const to = await ownerPhone(tx, ctx.merchantId);
  return to ? { ...msg, to } : null;
}
