import { generateObject, type LanguageModel } from "ai";
import { z } from "zod";
import { createAdminModel } from "../model";
import {
  extractShowImageProductQuery,
  isShowImageMessage,
  isTrackStatusMessage,
  matchMoreItemsNo,
  matchMoreItemsYes,
  matchOrderCancel,
  matchOrderConfirm,
} from "./phrases";
import type { CustomerOrderPendingSlot } from "@crackastore/db";
import type { ExtractionIntent, SlotExtraction } from "./types";

const modelSchema = z.object({
  intent: z.enum([
    "greeting",
    "browse",
    "product",
    "details",
    "confirm",
    "reject",
    "cancel",
    "change",
    "unrelated",
    "more_yes",
    "more_no",
    "track_status",
    "show_image",
  ]),
  productQuery: z.string().nullable(),
  qty: z.number().int().min(1).max(99).nullable(),
  variant: z.string().nullable(),
  name: z.string().nullable(),
  city: z.string().nullable(),
  address: z.string().nullable(),
});

function parseQty(text: string): number | null {
  const m = text.match(/\b([1-9]\d?)\b/);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 1 && n <= 99 ? n : null;
}

/**
 * Phrase / slot fallback when the model is unavailable or fails.
 */
export function fallbackExtract(input: {
  message: string;
  pendingSlot: CustomerOrderPendingSlot;
  /** Real in-stock names. Unknown text is not treated as a product without a match. */
  productNames?: string[];
}): SlotExtraction {
  const text = input.message.trim();
  if (!text) {
    return {
      intent: "greeting",
      productQuery: null,
      qty: null,
      variant: null,
      name: null,
      city: null,
      address: null,
      source: "fallback",
    };
  }

  if (matchOrderCancel(text)) {
    return emptyExtraction("cancel", "phrase");
  }

  if (isTrackStatusMessage(text)) {
    return emptyExtraction("track_status", "phrase");
  }

  if (isShowImageMessage(text)) {
    return {
      intent: "show_image",
      productQuery: extractShowImageProductQuery(text),
      qty: null,
      variant: null,
      name: null,
      city: null,
      address: null,
      source: "phrase",
    };
  }

  if (input.pendingSlot === "confirm" && matchOrderConfirm(text)) {
    return emptyExtraction("confirm", "phrase");
  }

  if (input.pendingSlot === "more_items") {
    if (matchMoreItemsYes(text)) return emptyExtraction("more_yes", "phrase");
    if (matchMoreItemsNo(text)) return emptyExtraction("more_no", "phrase");
  }

  if (input.pendingSlot === "reuse_details") {
    if (matchOrderConfirm(text) || matchMoreItemsYes(text)) {
      return emptyExtraction("confirm", "phrase");
    }
    if (matchMoreItemsNo(text)) return emptyExtraction("reject", "phrase");
  }

  if (input.pendingSlot === "qty") {
    const qty = parseQty(text);
    return {
      intent: "details",
      productQuery: null,
      qty,
      variant: null,
      name: null,
      city: null,
      address: null,
      source: "fallback",
    };
  }

  if (input.pendingSlot === "variant") {
    return {
      intent: "details",
      productQuery: null,
      qty: parseQty(text),
      variant: text.slice(0, 80),
      name: null,
      city: null,
      address: null,
      source: "fallback",
    };
  }

  if (input.pendingSlot === "name") {
    return {
      intent: "details",
      productQuery: null,
      qty: null,
      variant: null,
      name: text.slice(0, 80),
      city: null,
      address: null,
      source: "fallback",
    };
  }

  if (input.pendingSlot === "city") {
    return {
      intent: "details",
      productQuery: null,
      qty: null,
      variant: null,
      name: null,
      city: text.slice(0, 80),
      address: null,
      source: "fallback",
    };
  }

  if (input.pendingSlot === "address") {
    return {
      intent: "details",
      productQuery: null,
      qty: null,
      variant: null,
      name: null,
      city: null,
      address: text.slice(0, 300),
      source: "fallback",
    };
  }

  // Greetings and small talk are not product names.
  if (isSocialMessage(text)) {
    return emptyExtraction("greeting", "fallback");
  }

  if (
    isBrowseMessage(text) &&
    (input.pendingSlot === "product" || input.pendingSlot === "more_items")
  ) {
    return emptyExtraction("browse", "fallback");
  }

  if (input.pendingSlot === "product" || input.pendingSlot === "more_items") {
    const matched = matchKnownProduct(text, input.productNames ?? []);
    if (matched) {
      return {
        intent: "product",
        productQuery: matched,
        qty: parseQty(text),
        variant: null,
        name: null,
        city: null,
        address: null,
        source: "fallback",
      };
    }
  }

  return emptyExtraction("unrelated", "fallback");
}

const SOCIAL_FILLER =
  /^(?:there|sir|bhai|ji|jee|bro|dear|please|pls|team|dost)?$/i;

/**
 * Hello, salam, thanks, and short small talk.
 * These must never be searched as product names.
 */
export function isSocialMessage(text: string): boolean {
  const value = text
    .trim()
    .replace(/[.!?؟]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!value || value.length > 80) return false;

  if (
    /^(?:hi+|hello+|hey+|helo|salam|aoa|assalam(?:u ?alaikum| o alaikum)?|as+alam(?:u ?alaikum| o alaikum)?|salamualaikum|good (?:morning|evening|afternoon|night)|thanks|thank you|thx|shukriya|jazakallah|how are you|how r you|how're you|kya haal(?: hai)?|kaise ho|kese ho|kya scene)$/i.test(
      value,
    )
  ) {
    return true;
  }

  const prefixed = value.match(
    /^(?:hi+|hello+|hey+|salam|aoa|assalam(?:u ?alaikum| o alaikum)?)\b\s*(.*)$/i,
  );
  if (!prefixed) return false;
  return SOCIAL_FILLER.test((prefixed[1] ?? "").trim());
}

/**
 * Asking to see the catalog, not naming a product.
 */
export function isBrowseMessage(text: string): boolean {
  const value = text
    .trim()
    .toLowerCase()
    .replace(/[?.!؟]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!value || value.length > 60 || isSocialMessage(value)) return false;

  return (
    /^(?:what(?:'s| is| are) available|what do you (?:have|sell)|whats available|what products(?: do you have)?|available products?|show(?: me)?(?: the)? (?:products?|menu|catalog)|show me what you have|menu|catalog|product list|list(?: of)? products?)$/i.test(
      value,
    ) ||
    /^(?:kuch dikhao|kya available hai|kya available he|kya products hain|products dikhao|menu dikhao|kya kya hai|stock mein kya hai|kya hai stock mein)$/i.test(
      value,
    )
  );
}

/** Longest catalog name that the message clearly refers to. */
export function matchKnownProduct(text: string, productNames: string[]): string | null {
  const hay = text.toLowerCase().replace(/\s+/g, " ").trim();
  if (hay.length < 3) return null;
  let best: string | null = null;
  for (const raw of productNames) {
    const name = raw.trim();
    if (name.length < 3) continue;
    const lower = name.toLowerCase();
    const mentioned = hay.includes(lower) || (hay.length >= 3 && lower.includes(hay));
    if (!mentioned) continue;
    if (!best || name.length > best.length) best = name;
  }
  return best;
}

export type RecentOrderTurn = { role: "user" | "assistant"; text: string };

/** System-style slot prompt. Facts stay in the catalog list; the model only classifies. */
export function buildSlotExtractionPrompt(input: {
  storeName: string;
  pendingSlot: CustomerOrderPendingSlot;
  message: string;
  productNames: string[];
  recentMessages: RecentOrderTurn[];
}): string {
  const names = input.productNames
    .map((n) => n.trim())
    .filter(Boolean)
    .slice(0, 20);
  const history = input.recentMessages
    .slice(-6)
    .map((turn) => `${turn.role === "assistant" ? "Assistant" : "Customer"}: ${turn.text.trim()}`)
    .filter((line) => line.length > "Customer: ".length);

  return [
    "You extract order slots for a Pakistani cash-on-delivery shop on WhatsApp.",
    "You do not write the customer reply. Return only the JSON fields.",
    "Never invent prices, stock, product ids, or product names that are not in the message.",
    "",
    "Intents:",
    "- greeting: hello, salam, thanks, how are you. productQuery null.",
    "- browse: they ask what is available, for the menu, or to see products. productQuery null.",
    "- product: they name or describe an item from the in-stock list, or clearly ask for that kind of item.",
    "- details: they are answering the current slot (qty, variant, name, city, address).",
    "- confirm: yes to place the order or reuse saved details.",
    "- reject: no to reuse details.",
    "- cancel: stop the order.",
    "- change: correct a previous field.",
    "- unrelated: weather, jokes, or anything that is not an order. productQuery null.",
    "- more_yes / more_no: they want another item, or they do not.",
    "- track_status: they ask where their order is, for tracking, delivery timing, or order status. productQuery null.",
    "- show_image: they explicitly ask for a product photo/picture/tasveer. productQuery is the product name if they named one, otherwise null.",
    "",
    "Examples:",
    '- "hello" → greeting, productQuery null',
    '- "kya available hai" → browse, productQuery null',
    '- "lawn 3 piece" when a lawn suit is in the name list → product, productQuery "lawn 3 piece"',
    '- "2" while the slot is qty → details, qty 2, productQuery null',
    '- "where is my order" → track_status, productQuery null',
    '- "mera order kahan hai" → track_status, productQuery null',
    '- "photo bhejo" → show_image, productQuery null',
    '- "send photo of blue kameez" → show_image, productQuery "blue kameez"',
    '- "what is the weather" → unrelated, productQuery null',
    "",
    "Rules:",
    "- productQuery is only the product phrase, never a greeting and never the whole sentence \"I want to order\".",
    "- If the message does not name or describe a product, do not use intent product.",
    "- Use show_image only when they clearly ask for a photo/picture/image/tasveer — not for a normal product order.",
    "- While the slot is qty, variant, name, city, or address, prefer details unless they clearly switch to another product, ask for a photo, or ask for order status.",
    "- qty is an integer from 1 to 99 only when they clearly state a quantity, otherwise null.",
    "- name, city, and address stay null unless that field was clearly given.",
    "",
    `Store: ${input.storeName}`,
    `Current slot: ${input.pendingSlot}`,
    "",
    names.length ? "In-stock product names:" : "In-stock product names: none",
    ...names.map((name) => `- ${name}`),
    "",
    history.length ? "Recent chat (oldest first):" : "Recent chat: none",
    ...history,
    "",
    "Customer message:",
    input.message.trim().slice(0, 2000),
  ].join("\n");
}

function emptyExtraction(intent: ExtractionIntent, source: SlotExtraction["source"]): SlotExtraction {
  return {
    intent,
    productQuery: null,
    qty: null,
    variant: null,
    name: null,
    city: null,
    address: null,
    source,
  };
}

/**
 * Extract structured slots from the latest customer message.
 * Uses generateObject when AI_API_KEY is set; otherwise phrase/slot fallback.
 */
export async function extractCustomerSlots(input: {
  message: string;
  pendingSlot: CustomerOrderPendingSlot;
  storeName: string;
  productNames?: string[];
  recentMessages?: RecentOrderTurn[];
  model?: LanguageModel;
}): Promise<SlotExtraction> {
  const productNames = input.productNames ?? [];
  const fallback = fallbackExtract({
    message: input.message,
    pendingSlot: input.pendingSlot,
    productNames,
  });

  // Fast path: clear confirm/cancel/track/photo phrases never need the model.
  if (
    fallback.intent === "confirm" ||
    fallback.intent === "cancel" ||
    fallback.intent === "track_status" ||
    fallback.intent === "show_image"
  ) {
    return fallback;
  }
  if (
    (fallback.intent === "more_yes" || fallback.intent === "more_no") &&
    fallback.source === "phrase"
  ) {
    return fallback;
  }

  if (!process.env.AI_API_KEY?.trim() && !input.model) {
    return fallback;
  }

  try {
    const model = input.model ?? createAdminModel();
    const { object } = await generateObject({
      model,
      schema: modelSchema,
      temperature: 0,
      prompt: buildSlotExtractionPrompt({
        storeName: input.storeName,
        pendingSlot: input.pendingSlot,
        message: input.message,
        productNames,
        recentMessages: input.recentMessages ?? [],
      }),
    });

    const productQuery = object.productQuery?.trim() || null;
    const socialOnProductSlot =
      (input.pendingSlot === "product" || input.pendingSlot === "more_items") &&
      (isSocialMessage(input.message) || (productQuery != null && isSocialMessage(productQuery)));

    if (socialOnProductSlot) {
      return emptyExtraction("greeting", "model");
    }

    const onProductSlot = input.pendingSlot === "product" || input.pendingSlot === "more_items";
    if (onProductSlot && (object.intent === "browse" || isBrowseMessage(input.message))) {
      return emptyExtraction("browse", "model");
    }

    if (object.intent === "track_status" || isTrackStatusMessage(input.message)) {
      return emptyExtraction("track_status", "model");
    }

    if (object.intent === "show_image" || isShowImageMessage(input.message)) {
      return {
        intent: "show_image",
        productQuery: productQuery ?? extractShowImageProductQuery(input.message),
        qty: null,
        variant: null,
        name: null,
        city: null,
        address: null,
        source: "model",
      };
    }

    return {
      intent: object.intent,
      productQuery,
      qty: object.qty,
      variant: object.variant?.trim() || null,
      name: object.name?.trim() || null,
      city: object.city?.trim() || null,
      address: object.address?.trim() || null,
      source: "model",
    };
  } catch {
    return fallback;
  }
}
