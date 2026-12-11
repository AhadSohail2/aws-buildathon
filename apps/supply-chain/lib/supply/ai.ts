/**
 * OpenAI (or Anthropic) for supplier conversations. Uses the platform's
 * shared AI settings: AI_PROVIDER (openai | anthropic), AI_API_KEY, AI_MODEL.
 *
 * - Reading replies: the model fills the same `ParsedReply` contract as the
 *   rule-based parser. Any failure (no key, timeout, bad output) falls back
 *   to the rules, so the flow never stops because of the AI.
 * - Writing to suppliers: the model rewrites the app's message naturally in
 *   the same language and script. The rewrite is used only if it keeps every
 *   number of the original (price, quantity, days…); otherwise the template
 *   is sent. Prices and limits always come from the app, never the model.
 *
 * Calls are made outside database transactions. SUPPLY_AI=off disables both.
 */
import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";
import { generateText, Output, type LanguageModel } from "ai";
import { z } from "zod";
import { normalizeText, parsedReplySchema, parseSupplierReply, type ParsedReply, type ParseHints } from "./parser";

const TIMEOUT_MS = 12_000;

export function aiEnabled(): boolean {
  return Boolean(process.env.AI_API_KEY?.trim()) && process.env.SUPPLY_AI?.trim().toLowerCase() !== "off";
}

function model(): LanguageModel {
  const apiKey = process.env.AI_API_KEY!.trim();
  const provider = (process.env.AI_PROVIDER ?? "openai").trim().toLowerCase();
  const id = process.env.AI_MODEL?.trim();
  if (provider === "anthropic") return createAnthropic({ apiKey })(id || "claude-sonnet-4-5");
  return createOpenAI({ apiKey })(id || "gpt-4.1-mini");
}

/** What the model returns. Money in rupees (the app converts to paisa). */
const aiReplySchema = z.object({
  pricePerPieceRupees: z.number().nullable().describe("Unit price per piece in rupees. If only a total for the whole quantity is given, divide by the quantity. null if no price."),
  quantity: z.number().int().nullable().describe("Quantity the supplier mentions (e.g. a minimum order), else null."),
  deliveryDays: z.number().int().nullable().describe("Days until delivery, else null. 'kal' = 1, 'parson' = 2, a week = 7."),
  deliveryCostRupees: z.number().nullable().describe("Delivery charge in rupees for the whole order. 0 if delivery is free. null if not mentioned."),
  paymentTerms: z.string().nullable().describe("Payment terms as written (advance, COD, credit days), else null."),
  isFinalOffer: z.boolean().describe("The supplier says this is their last/final/lowest price."),
  declined: z.boolean().describe("The supplier cannot supply (no stock, refuses)."),
  deferred: z.boolean().describe("The supplier will reply later and gives no price now."),
  confirmed: z.boolean().describe("The supplier agrees/confirms (ok, done, theek hai, ji) e.g. confirming an order."),
  missing: z.enum(["none", "price", "delivery"]).describe("What is still unclear for a quote: 'price' if no usable price, 'delivery' if price is clear but delivery time is missing, else 'none'."),
  confidence: z.number().min(0).max(1).describe("How sure you are about the price you read (0 to 1)."),
});

const PARSE_SYSTEM = `You read WhatsApp replies from wholesale suppliers in Pakistan to a shop that asked them for a price quote.
Replies may be in English, Roman Urdu, Urdu script (with Urdu digits) or a mix, and may write numbers in words ("saat sau nabbe" = 790).
Extract the quote exactly as the supplier stated it. Never invent or guess numbers that are not in the message.
"Rs", "rupay", "روپے" are rupees. "k" means thousand. Prices are per piece unless the supplier clearly gives a total.`;

const toPaisa = (rupees: number | null) => (rupees == null || !Number.isFinite(rupees) || rupees < 0 ? null : Math.round(rupees * 100));

/** AI reading of a reply, or the rule-based result when the AI is off or fails. */
export async function parseReply(text: string, hints: ParseHints = {}): Promise<ParsedReply & { parsedBy: "ai" | "rules" }> {
  const rules = parseSupplierReply(text, hints);
  if (!aiEnabled()) return { ...rules, parsedBy: "rules" };
  try {
    const { output } = await generateText({
      model: model(),
      system: PARSE_SYSTEM,
      prompt: `${hints.quantity ? `The shop asked for ${hints.quantity} pieces.\n` : ""}Supplier's reply:\n"""${text}"""`,
      output: Output.object({ schema: aiReplySchema }),
      abortSignal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const unitPrice = toPaisa(output.pricePerPieceRupees);
    const parsed = parsedReplySchema.parse({
      unitPrice: unitPrice && unitPrice > 0 ? unitPrice : null,
      quantity: output.quantity && output.quantity > 0 ? output.quantity : null,
      deliveryDays: output.deliveryDays != null && output.deliveryDays >= 0 && output.deliveryDays <= 365 ? output.deliveryDays : null,
      deliveryCost: toPaisa(output.deliveryCostRupees),
      paymentTerms: output.paymentTerms?.trim() || null,
      isFinalOffer: output.isFinalOffer,
      declined: output.declined,
      deferred: output.deferred && !unitPrice,
      confirmed: output.confirmed,
      needsClarification: !output.declined && (output.missing !== "none" || output.deferred),
      clarificationQuestion: output.declined
        ? null
        : output.deferred && !unitPrice
          ? "later"
          : output.missing === "none"
            ? null
            : output.missing,
      confidence: output.confidence,
    });
    return { ...parsed, parsedBy: "ai" };
  } catch (e) {
    console.warn("supply ai: reply parsing fell back to rules:", e instanceof Error ? e.message : e);
    return { ...rules, parsedBy: "rules" };
  }
}

/** Every number in a text (Urdu digits normalised, thousands separators removed). */
export function numbersIn(text: string): string[] {
  return (normalizeText(text).replace(/(\d),(?=\d{3}\b)/g, "$1").match(/\d+(?:\.\d+)?/g) ?? []).map((n) => String(Number(n))).sort();
}

/** True when `rewritten` contains each number of `original` (at least as often). */
export function keepsNumbers(original: string, rewritten: string): boolean {
  const have = numbersIn(rewritten);
  for (const n of numbersIn(original)) {
    const i = have.indexOf(n);
    if (i < 0) return false;
    have.splice(i, 1);
  }
  return true;
}

const WRITE_SYSTEM = `You write short WhatsApp messages from a small Pakistani shop to its wholesale supplier.
Rewrite the given message so it sounds natural and polite, like a real shopkeeper.
Rules:
- Keep the same language and script (Roman Urdu stays Roman Urdu, Urdu script stays Urdu script, English stays English).
- Keep every number exactly as written (prices, quantities, days, times, order numbers), with the same digits.
- Do not add any new prices, discounts, promises or facts. Do not remove any request.
- 1 to 3 short sentences. No emojis, no markdown. Reply with the message only.`;

/** A natural rewrite of a supplier message, or the original when the AI is off, fails or changes a number. */
export async function polishSupplierMessage(text: string): Promise<string> {
  if (!aiEnabled()) return text;
  try {
    const { text: out } = await generateText({
      model: model(),
      system: WRITE_SYSTEM,
      prompt: text,
      abortSignal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const rewritten = out.trim().replace(/^"|"$/g, "");
    if (rewritten.length < 8 || rewritten.length > text.length * 2 + 200) return text;
    return keepsNumbers(text, rewritten) ? rewritten : text;
  } catch (e) {
    console.warn("supply ai: message rewrite fell back to template:", e instanceof Error ? e.message : e);
    return text;
  }
}
