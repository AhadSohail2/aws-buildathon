import { generateObject, type LanguageModel } from "ai";
import { z } from "zod";
import { createAdminModel } from "../model";
import { detectCustomerLanguage, type CustomerLanguage } from "./language";
import { matchConfirmationPhrase } from "./phrases";
import type { QuestionTopic } from "./templates";

export type CustomerReplyIntent =
  | "confirm"
  | "cancel"
  | "change_address"
  | "question"
  | "escalate";

export type ClassifySource = "phrase" | "model" | "fallback";

export type ClassifyCustomerReplyResult = {
  intent: CustomerReplyIntent;
  language: CustomerLanguage;
  source: ClassifySource;
  /** Set when intent is change_address and the customer stated a full replacement. */
  address?: string | null;
  /** Set when intent is question. */
  questionTopic?: QuestionTopic | null;
  /** Short reason for escalate / debugging. */
  reason?: string | null;
};

const modelSchema = z.object({
  intent: z.enum(["confirm", "cancel", "change_address", "question", "escalate"]),
  /** Full new street address only when the customer clearly gave one. Same city assumed. */
  newAddress: z.string().nullable(),
  questionTopic: z.enum([
    "total",
    "items",
    "address",
    "payment",
    "hold",
    "cancel_hint",
    "other",
  ]).nullable(),
  reason: z.string().nullable(),
});

function orderFactsBlock(input: {
  orderNumber: number;
  customerName: string;
  city: string;
  address: string;
  lines: Array<{ name: string; variant: string; qty: number }>;
  totalLabel: string;
}): string {
  const lines = input.lines
    .map((l) => `- ${l.name}${l.variant && l.variant !== "Default" ? ` (${l.variant})` : ""} × ${l.qty}`)
    .join("\n");
  return [
    `Order #${input.orderNumber}`,
    `Customer: ${input.customerName}`,
    `City: ${input.city}`,
    `Current address: ${input.address}`,
    `Total (COD): ${input.totalLabel}`,
    "Items:",
    lines,
  ].join("\n");
}

function normalizeReply(message: string): string {
  return message
    .trim()
    .toLowerCase()
    .replace(/[.!?؟]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Thanks and delivery-timing questions. These are not a confirm and not an escalation. */
export function isHoldMessage(message: string): boolean {
  const value = normalizeReply(message);
  if (!value || value.length > 120) return false;
  if (
    /^(?:thanks|thank you|thankyou|shukriya|jazakallah|ok thanks|thanks a lot|thank you so much)$/.test(
      value,
    )
  ) {
    return true;
  }
  if (
    /\b(?:when will|when does|delivery time|how long|eta|kab aaye|kab aayega|kab ayega|kab tak|kitne din|kab deliver)\b/.test(
      value,
    )
  ) {
    return !/\b(?:cancel|discount|complaint|another item|wrong item|change the)\b/.test(value);
  }
  return false;
}

/**
 * Classify a customer reply for order confirmation.
 * Exact YES / CANCEL phrases are the only confirm and cancel.
 * Thanks and delivery questions get a reply. Item changes, discounts,
 * complaints, and a new city escalate.
 */
export async function classifyCustomerReply(input: {
  message: string;
  order: {
    orderNumber: number;
    customerName: string;
    city: string;
    address: string;
    lines: Array<{ name: string; variant: string; qty: number }>;
    totalLabel: string;
  };
  previousLanguage?: CustomerLanguage | null;
  /** Injected in tests; defaults to createAdminModel(). */
  model?: LanguageModel;
}): Promise<ClassifyCustomerReplyResult> {
  const language = detectCustomerLanguage(input.message);
  const phrase = matchConfirmationPhrase(input.message);
  if (phrase === "confirm" || phrase === "cancel") {
    return { intent: phrase, language, source: "phrase" };
  }

  if (isHoldMessage(input.message)) {
    return {
      intent: "question",
      language,
      source: "phrase",
      questionTopic: "hold",
    };
  }

  try {
    const model = input.model ?? createAdminModel();
    const { object } = await generateObject({
      model,
      schema: modelSchema,
      temperature: 0,
      prompt: [
        "You classify a Pakistani COD shop customer's WhatsApp reply about one order.",
        "Return only the JSON schema fields. Do not write the customer reply.",
        "",
        "Intents:",
        "- confirm: only if they clearly accept. The system still confirms only on an exact YES phrase.",
        "- cancel: only if they clearly want the order cancelled. The system cancels only on an exact CANCEL phrase.",
        "- change_address: a clear new street address in the same city. A new city is escalate, not change_address.",
        "- question: total, items, address, payment, delivery timing, or thanks.",
        "- escalate: a different item, a discount, a complaint, or a new city. Not thanks. Not \"when will it come\".",
        "",
        "Rules:",
        "- Bare \"ok\" alone is question with topic hold, not confirm.",
        "- \"when will it come\", \"how long\", and \"thanks\" are question with topic hold.",
        "- A cancel sentence that is not the single word CANCEL is question with topic cancel_hint.",
        "- newAddress: full replacement street text in the same city, or null. Never invent an address.",
        "- questionTopic: total | items | address | payment | hold | cancel_hint | other | null.",
        "- Use other only for a different item, a discount, a complaint, or a new city.",
        "- reason: short English note when escalate, else null.",
        "- Do not invent order facts. Use only the order block below.",
        "",
        "Order:",
        orderFactsBlock(input.order),
        "",
        "Customer message:",
        input.message.trim().slice(0, 2000),
      ].join("\n"),
    });

    if (object.intent === "change_address") {
      const address = object.newAddress?.trim() ?? "";
      if (address.length < 8) {
        return {
          intent: "escalate",
          language,
          source: "model",
          reason: "Address change requested without a clear new address",
        };
      }
      return {
        intent: "change_address",
        language,
        source: "model",
        address,
        reason: object.reason,
      };
    }

    if (object.intent === "confirm") {
      return {
        intent: "question",
        language,
        source: "model",
        questionTopic: "hold",
        reason: "Confirm only on an exact YES phrase",
      };
    }

    if (object.intent === "cancel") {
      return {
        intent: "question",
        language,
        source: "model",
        questionTopic: "cancel_hint",
        reason: "Cancel only on an exact CANCEL phrase",
      };
    }

    if (object.intent === "question") {
      const topic = object.questionTopic ?? "other";
      if (topic === "other") {
        return {
          intent: "escalate",
          language,
          source: "model",
          reason: object.reason ?? "Question needs a person",
          questionTopic: topic,
        };
      }
      return {
        intent: "question",
        language,
        source: "model",
        questionTopic: topic,
        reason: object.reason,
      };
    }

    if (object.intent === "escalate") {
      return {
        intent: object.intent,
        language,
        source: "model",
        reason: object.reason,
      };
    }

    return {
      intent: "escalate",
      language,
      source: "fallback",
      reason: "Unrecognized model intent",
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      intent: "escalate",
      language,
      source: "fallback",
      reason: `Classifier failed: ${message.slice(0, 200)}`,
    };
  }
}
