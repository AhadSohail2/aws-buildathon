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
  questionTopic: z.enum(["total", "items", "address", "payment", "other"]).nullable(),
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

/**
 * Classify a customer reply for order confirmation.
 * 1) Exact phrase confirm/cancel
 * 2) Structured model JSON
 * 3) Escalate on failure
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

  try {
    const model = input.model ?? createAdminModel();
    const { object } = await generateObject({
      model,
      schema: modelSchema,
      temperature: 0,
      prompt: [
        "You classify a Pakistani COD shop customer's WhatsApp reply about one order.",
        "Return only the JSON schema fields.",
        "",
        "Intents:",
        '- confirm: they accept the order as-is',
        "- cancel: they want the order cancelled",
        "- change_address: they give a clear new delivery address (street/house). Do not change city.",
        "- question: they ask about total, items, address, or payment/COD",
        "- escalate: anything else (item changes, fees, complaints, unclear, media references, major changes)",
        "",
        "Rules:",
        '- Bare "ok" alone is escalate, not confirm.',
        "- newAddress: full replacement street address text, or null. Never invent an address.",
        "- questionTopic: total | items | address | payment | other | null. Use other when the question is not factual about this order.",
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

    if (object.intent === "confirm" || object.intent === "cancel" || object.intent === "escalate") {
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
