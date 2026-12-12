import { AgentTurnStatus, withTenant } from "@crackastore/db";
import {
  fromJson,
  getCustomer,
  normalisePkMobile,
  notifyNewOrderOwners,
  placeCodOrder,
  listInStockProducts,
  searchShopProducts,
  type ShopProduct,
  type ShopProductColor,
} from "@crackastore/store";
import type { LanguageModel } from "ai";
import { loadSessionMessages } from "../history";
import { loadOrCreateDraft, saveDraft } from "./draft-store";
import { extractCustomerSlots, isBrowseMessage, isSocialMessage } from "./extract";
import { resolveOrderLanguage } from "./language";
import { markDraftPlaced, reduceCustomerOrder } from "./reducer";
import { buildCustomerOwnerEscalationMessage, renderReplyBrief } from "./templates";
import type { CatalogFacts, DraftState, OrderStatusFact } from "./types";
import { emptyDraft } from "./types";

function toShopProduct(p: {
  id: string;
  name: string;
  sku: string;
  price: number;
  stock: number;
  description: string;
  colors: unknown;
  sizes: string[];
}): ShopProduct {
  const colors = (fromJson<ShopProductColor[]>(p.colors) ?? [])
    .filter((c) => c?.name)
    .map((c) => ({ name: c.name, hex: c.hex }));
  const description = p.description.replace(/\s+/g, " ").trim();
  return {
    id: p.id,
    name: p.name,
    sku: p.sku,
    price: p.price,
    stock: p.stock,
    description:
      description.length <= 120 ? description : `${description.slice(0, 119).trimEnd()}…`,
    colors,
    sizes: p.sizes ?? [],
  };
}

const productSelect = {
  id: true,
  name: true,
  sku: true,
  price: true,
  stock: true,
  description: true,
  colors: true,
  sizes: true,
} as const;

export type RunCustomerOrderTurnInput = {
  storeId: string;
  sessionId: string;
  inboundMessageId: string;
  customerPhone: string;
  messageText: string;
  /** Non-text inbound (image/voice) — ask them to type. */
  nonText?: boolean;
  replyToCustomer: (text: string) => Promise<void>;
  /** WhatsApp the store owner (admin phone). Optional in tests. */
  notifyOwner?: (text: string) => Promise<void>;
  /** Send a product photo. Optional in tests. */
  sendWhatsAppImage?: (input: {
    imageBase64: string;
    mimetype?: string;
    caption?: string;
  }) => Promise<void>;
  /** Injected in tests. */
  model?: LanguageModel;
};

export type RunCustomerOrderTurnResult =
  | { status: "skipped"; reason: string }
  | { status: "replied"; text: string }
  | { status: "failed"; error: string };

/**
 * One customer WhatsApp turn: structured draft and templates.
 * The model only classifies the message. Reply text comes from templates.
 */
export async function runCustomerOrderTurn(
  input: RunCustomerOrderTurnInput,
): Promise<RunCustomerOrderTurnResult> {
  const existing = await withTenant(input.storeId, (tx) =>
    tx.agentTurn.findUnique({ where: { inboundMessageId: input.inboundMessageId } }),
  );
  if (existing?.status === AgentTurnStatus.replied) {
    return { status: "skipped", reason: "already_replied" };
  }

  await upsertTurn(input, AgentTurnStatus.running);

  try {
    const store = await withTenant(input.storeId, (tx) =>
      tx.tenant.findUnique({
        where: { id: input.storeId },
        select: {
          name: true,
          deliveryFee: true,
          freeDeliveryOver: true,
          minOrder: true,
          codLimit: true,
        },
      }),
    );
    if (!store) {
      await upsertTurn(input, AgentTurnStatus.failed, "store_not_found");
      return { status: "failed", error: "store_not_found" };
    }

    const phone = normalisePkMobile(input.customerPhone) ?? input.customerPhone;
    let { draft, rowId, staleReset } = await loadOrCreateDraft(input.storeId, input.sessionId);

    if (input.nonText || !input.messageText.trim()) {
      const language = draft.language ?? "en";
      const text = renderReplyBrief(
        input.nonText ? { kind: "type_text" } : { kind: "greeting", storeName: store.name },
        language,
      );
      await input.replyToCustomer(text);
      await upsertTurn(input, AgentTurnStatus.replied);
      return { status: "replied", text };
    }

    draft = {
      ...draft,
      language: resolveOrderLanguage(input.messageText, draft.language),
    };

    const stocked = await listInStockProducts(input.storeId, 10);
    const history = await loadSessionMessages(input.storeId, input.sessionId, 8);
    const extraction = await extractCustomerSlots({
      message: input.messageText,
      pendingSlot: draft.pendingSlot,
      storeName: store.name,
      productNames: stocked.map((p) => p.name),
      recentMessages: priorTurns(history, input.messageText),
      model: input.model,
    });

    const customer = await getCustomer(input.storeId, phone);
    const previousOrder =
      customer && customer.orders > 0 && customer.addresses[0]
        ? {
            name: customer.name,
            city: customer.addresses[0].city || customer.city,
            address: customer.addresses[0].address,
          }
        : null;

    const productQuery = extraction.productQuery?.trim() ?? "";
    const needsSearch =
      (extraction.intent === "product" || extraction.intent === "show_image") &&
      productQuery.length > 0 &&
      !isSocialMessage(input.messageText) &&
      !isSocialMessage(productQuery);

    const search = needsSearch
      ? await searchShopProducts(input.storeId, productQuery, 5)
      : null;

    const browsing =
      extraction.intent === "browse" || isBrowseMessage(input.messageText);
    const needsCatalog =
      browsing ||
      (search != null &&
        !(search.exact && search.exact.stock > 0) &&
        !search.matches.some((p) => p.stock > 0));
    const catalog = needsCatalog ? stocked.slice(0, 5) : [];

    const pendingProduct = draft.pendingProductId
      ? await loadProduct(input.storeId, draft.pendingProductId)
      : null;

    const lineProducts = await loadLineProducts(input.storeId, draft);
    const latestOrder = await loadLatestOrderStatus(input.storeId, phone, draft);

    const facts: CatalogFacts = {
      storeName: store.name,
      blocked: Boolean(customer?.blocked),
      previousOrder,
      pendingProduct,
      lineProducts,
      search,
      catalog,
      delivery: { fee: store.deliveryFee, freeOver: store.freeDeliveryOver },
      minOrder: store.minOrder,
      codLimit: store.codLimit,
      latestOrder,
    };

    let result = reduceCustomerOrder({
      draft,
      extraction,
      facts,
      phone,
      messageText: input.messageText,
    });

    if (staleReset && result.brief.kind !== "blocked" && result.brief.kind !== "cancelled") {
      // Prefer an explicit stale notice on the first message after expiry.
      if (result.brief.kind === "greeting" || result.brief.kind === "ask_product") {
        result = { ...result, brief: { kind: "stale_reset" } };
      }
    }

    if (result.shouldPlace) {
      // Idempotent: already placed.
      if (result.draft.orderId && result.draft.orderNumber != null) {
        result = {
          draft: result.draft,
          brief: { kind: "placed", orderNumber: result.draft.orderNumber },
          shouldPlace: false,
        };
      } else {
        const placed = await placeCodOrder(input.storeId, {
          phone,
          name: result.draft.customerName!,
          address: result.draft.address!,
          city: result.draft.cityMatch ?? result.draft.cityInput!,
          lines: result.draft.lines,
          source: "whatsapp",
          confirmationStatus: "confirmed",
        });

        if (!placed.ok) {
          result = {
            draft: { ...result.draft, phase: "collecting", pendingSlot: "product" },
            brief: { kind: "error", message: placed.error },
            shouldPlace: false,
          };
        } else {
          // Persist orderId in the same logical step before thank-you.
          const placedDraft = markDraftPlaced(result.draft, placed.order.id, placed.order.number);
          await saveDraft(input.storeId, rowId, placedDraft);
          void notifyNewOrderOwners({
            tenantId: input.storeId,
            storeName: store.name,
            orderNumber: placed.order.number,
            totalPaisa: placed.order.total,
            customerName: placedDraft.customerName ?? "",
            city: placedDraft.cityMatch ?? placedDraft.cityInput ?? "",
          });
          result = {
            draft: placedDraft,
            brief: { kind: "placed", orderNumber: placed.order.number },
            shouldPlace: false,
          };
        }
      }
    } else {
      await saveDraft(input.storeId, rowId, result.draft);
    }

    if (result.shouldEscalateOwner && input.notifyOwner) {
      void input
        .notifyOwner(
          buildCustomerOwnerEscalationMessage({
            storeName: store.name,
            customerPhone: phone,
            customerName:
              result.draft.customerName ??
              latestOrder?.customerName ??
              customer?.name ??
              null,
            order: latestOrder,
            customerMessage: input.messageText,
          }),
        )
        .catch((error) => {
          console.error(
            JSON.stringify({
              scope: "customer-order-turn",
              storeId: input.storeId,
              event: "owner_notify_failed",
              error: error instanceof Error ? error.message : String(error),
            }),
          );
        });
    }

    const language = result.draft.language ?? "en";
    let brief = result.brief;

    if (brief.kind === "product_photo") {
      const image = await loadProductImageBase64(input.storeId, brief.productId);
      if (image && input.sendWhatsAppImage) {
        try {
          await input.sendWhatsAppImage({
            imageBase64: image.base64,
            mimetype: image.mimetype,
            caption: brief.productName,
          });
        } catch (imageError) {
          console.error(
            JSON.stringify({
              scope: "customer-order-turn",
              storeId: input.storeId,
              event: "product_photo_send_failed",
              error: imageError instanceof Error ? imageError.message : String(imageError),
            }),
          );
          brief = {
            kind: "product_photo_missing",
            productName: brief.productName,
          };
        }
      } else {
        brief = {
          kind: "product_photo_missing",
          productName: brief.productName,
        };
      }
    }

    const text = renderReplyBrief(brief, language);

    await input.replyToCustomer(text);
    await upsertTurn(input, AgentTurnStatus.replied);
    return { status: "replied", text };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(
      JSON.stringify({
        scope: "customer-order-turn",
        storeId: input.storeId,
        event: "turn_failed",
        error: message,
      }),
    );
    try {
      await input.replyToCustomer(
        "Sorry, something went wrong on our side. Please send your message again in a moment.",
      );
      await upsertTurn(input, AgentTurnStatus.failed, message);
    } catch (replyError) {
      const replyMsg = replyError instanceof Error ? replyError.message : String(replyError);
      await upsertTurn(input, AgentTurnStatus.failed, `${message}; reply: ${replyMsg}`);
    }
    return { status: "failed", error: message };
  }
}

async function loadProduct(tenantId: string, productId: string): Promise<ShopProduct | null> {
  return withTenant(tenantId, async (tx) => {
    const p = await tx.product.findFirst({
      where: { id: productId, status: "active" },
      select: productSelect,
    });
    return p ? toShopProduct(p) : null;
  });
}

type ProductImageMeta = { key: string };

function parseProductImages(raw: unknown): ProductImageMeta[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (item): item is ProductImageMeta =>
      !!item &&
      typeof item === "object" &&
      typeof (item as ProductImageMeta).key === "string" &&
      (item as ProductImageMeta).key.length > 0,
  );
}

function absoluteMediaUrl(key: string, width: 400 | 800 | 1200 = 800): string {
  const base = (
    process.env.BETTER_AUTH_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "http://localhost:3000"
  ).replace(/\/$/, "");
  return `${base}/media/${key}-${width}.webp`;
}

/** Load the first product photo as base64 for WhatsApp (private /media via platform). */
async function loadProductImageBase64(
  tenantId: string,
  productId: string,
): Promise<{ base64: string; mimetype: string } | null> {
  const key = await withTenant(tenantId, async (tx) => {
    const row = await tx.product.findFirst({
      where: { id: productId, status: "active" },
      select: { images: true },
    });
    return parseProductImages(row?.images)[0]?.key ?? null;
  });
  if (!key) return null;

  try {
    const res = await fetch(absoluteMediaUrl(key, 800), { cache: "no-store" });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (!buf.length) return null;
    return { base64: buf.toString("base64"), mimetype: "image/webp" };
  } catch {
    return null;
  }
}

async function loadLatestOrderStatus(
  tenantId: string,
  phone: string,
  draft: DraftState,
): Promise<OrderStatusFact | null> {
  return withTenant(tenantId, async (tx) => {
    const row = draft.orderId
      ? await tx.order.findFirst({
          where: { id: draft.orderId },
          select: {
            number: true,
            status: true,
            packed: true,
            trackingNo: true,
            customerName: true,
            customerCity: true,
            eta: true,
            lines: { select: { name: true, variant: true, qty: true } },
          },
        })
      : await tx.order.findFirst({
          where: { customerPhone: phone },
          orderBy: { placedAt: "desc" },
          select: {
            number: true,
            status: true,
            packed: true,
            trackingNo: true,
            customerName: true,
            customerCity: true,
            eta: true,
            lines: { select: { name: true, variant: true, qty: true } },
          },
        });
    if (!row) return null;
    return {
      number: row.number,
      status: row.status,
      packed: row.packed,
      trackingNo: row.trackingNo,
      customerName: row.customerName,
      city: row.customerCity,
      eta: row.eta?.toISOString() ?? null,
      lines: row.lines.map((l) => ({
        name: l.name,
        variant: l.variant ?? "",
        qty: l.qty,
      })),
    };
  });
}

async function loadLineProducts(
  tenantId: string,
  draft: DraftState,
): Promise<Record<string, ShopProduct>> {
  const ids = [...new Set(draft.lines.map((l) => l.productId))];
  if (!ids.length) return {};
  return withTenant(tenantId, async (tx) => {
    const rows = await tx.product.findMany({
      where: { id: { in: ids } },
      select: productSelect,
    });
    const out: Record<string, ShopProduct> = {};
    for (const row of rows) out[row.id] = toShopProduct(row);
    return out;
  });
}

function priorTurns(
  messages: Array<{ role: string; content: unknown }>,
  current: string,
): Array<{ role: "user" | "assistant"; text: string }> {
  const turns: Array<{ role: "user" | "assistant"; text: string }> = [];
  for (const message of messages) {
    if (message.role !== "user" && message.role !== "assistant") continue;
    if (typeof message.content !== "string") continue;
    const text = message.content.trim();
    if (!text) continue;
    turns.push({ role: message.role, text });
  }
  const last = turns[turns.length - 1];
  if (last?.role === "user" && last.text === current.trim()) turns.pop();
  return turns.slice(-6);
}

async function upsertTurn(
  input: RunCustomerOrderTurnInput,
  status: (typeof AgentTurnStatus)[keyof typeof AgentTurnStatus],
  error?: string,
): Promise<void> {
  await withTenant(input.storeId, (tx) =>
    tx.agentTurn.upsert({
      where: { inboundMessageId: input.inboundMessageId },
      create: {
        tenantId: input.storeId,
        sessionId: input.sessionId,
        inboundMessageId: input.inboundMessageId,
        status,
        error: error?.slice(0, 2000),
      },
      update: {
        status,
        error: error?.slice(0, 2000) ?? null,
      },
    }),
  );
}

export { emptyDraft };
