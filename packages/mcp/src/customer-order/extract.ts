import { generateObject, type LanguageModel } from "ai";
import { z } from "zod";
import { createAdminModel } from "../model";
import {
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

  return {
    intent: "product",
    productQuery: text.slice(0, 200),
    qty: parseQty(text),
    variant: null,
    name: null,
    city: null,
    address: null,
    source: "fallback",
  };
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
  model?: LanguageModel;
}): Promise<SlotExtraction> {
  const fallback = fallbackExtract({
    message: input.message,
    pendingSlot: input.pendingSlot,
  });

  // Fast path: clear confirm/cancel phrases never need the model.
  if (fallback.intent === "confirm" || fallback.intent === "cancel") {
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
      prompt: [
        "Extract order slots from a Pakistani COD shop WhatsApp customer message.",
        "Return only the JSON fields.",
        `Store: ${input.storeName}`,
        `Current question slot: ${input.pendingSlot}`,
        "",
        "Intents:",
        "- greeting: hello / salam only",
        "- browse: they ask what is available, for the menu, or to see products. productQuery null",
        "- product: they name or ask about a product",
        "- details: answering name/city/address/qty/variant",
        "- confirm: yes to place the order",
        "- reject: no to reuse details / soft no",
        "- cancel: stop the order",
        "- change: correct a previous field",
        "- unrelated: off-topic",
        "- more_yes / more_no: want another item or not",
        "",
        "Rules:",
        "- productQuery: the product phrase only, or null",
        "- Never invent prices or product ids",
        "- qty: integer 1–99 when clearly stated, else null",
        "- Keep name/city/address null unless clearly provided",
        "",
        "Customer message:",
        input.message.trim().slice(0, 2000),
      ].join("\n"),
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
