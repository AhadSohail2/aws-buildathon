import { orderTotal, type Order } from "@crackastore/store";
import { formatRs } from "../money";
import type { CustomerLanguage } from "./language";

export type OrderMessageContext = {
  storeName: string;
  order: Pick<Order, "number" | "lines" | "deliveryFee" | "customer">;
};

function lineSummary(order: OrderMessageContext["order"]): string {
  return order.lines
    .map((l) => {
      const variant = l.variant && l.variant !== "Default" ? ` (${l.variant})` : "";
      return `• ${l.name}${variant} × ${l.qty} — ${formatRs(l.qty * l.unitPrice)}`;
    })
    .join("\n");
}

function totalsBlock(order: OrderMessageContext["order"], language: CustomerLanguage): string {
  const merchandise = order.lines.reduce((s, l) => s + l.qty * l.unitPrice, 0);
  const total = orderTotal(order);
  if (language === "ur") {
    return [
      `اشیاء: ${formatRs(merchandise)}`,
      `ڈیلیوری: ${formatRs(order.deliveryFee)}`,
      `کل (کیش آن ڈیلیوری): ${formatRs(total)}`,
    ].join("\n");
  }
  if (language === "roman_ur") {
    return [
      `Items: ${formatRs(merchandise)}`,
      `Delivery: ${formatRs(order.deliveryFee)}`,
      `Kul (Cash on Delivery): ${formatRs(total)}`,
    ].join("\n");
  }
  return [
    `Items: ${formatRs(merchandise)}`,
    `Delivery: ${formatRs(order.deliveryFee)}`,
    `Total (Cash on Delivery): ${formatRs(total)}`,
  ].join("\n");
}

function addressBlock(order: OrderMessageContext["order"], language: CustomerLanguage): string {
  const line = `${order.customer.address}, ${order.customer.city}`;
  if (language === "ur") return `پتہ: ${line}`;
  if (language === "roman_ur") return `Address: ${line}`;
  return `Delivery address: ${line}`;
}

/** First outreach: Roman Urdu + English (language unknown). */
export function buildInitialConfirmationMessage(ctx: OrderMessageContext): string {
  const { storeName, order } = ctx;
  const lines = lineSummary(order);
  const total = formatRs(orderTotal(order));
  return [
    `Assalam o alaikum ${order.customer.name},`,
    "",
    `${storeName} se aap ka order #${order.number} receive ho gaya hai.`,
    "",
    lines,
    "",
    `Kul (Cash on Delivery): ${total}`,
    `Address: ${order.customer.address}, ${order.customer.city}`,
    "",
    `Barah-e-karam order confirm karein — "Haan" ya "Yes" likhein.`,
    `Address change ya cancel karna ho to isi chat mein likh dein.`,
    "",
    "—",
    "",
    `Hello ${order.customer.name},`,
    "",
    `We received your order #${order.number} from ${storeName}.`,
    "",
    lines,
    "",
    `Total (Cash on Delivery): ${total}`,
    `Delivery address: ${order.customer.address}, ${order.customer.city}`,
    "",
    `Please reply "Yes" to confirm this order.`,
    `If you need to change the address or cancel, just tell us here.`,
  ].join("\n");
}

export function buildReminderMessage(ctx: OrderMessageContext, language?: CustomerLanguage | null): string {
  const { order } = ctx;
  if (language === "ur") {
    return [
      `السلام علیکم ${order.customer.name}،`,
      "",
      `آرڈر #${order.number} کی تصدیق کا انتظار ہے۔`,
      `براہِ کرم "ہاں" لکھ کر تصدیق کریں، یا پتہ تبدیل / منسوخ کا پیغام بھیجیں۔`,
    ].join("\n");
  }
  if (language === "roman_ur") {
    return [
      `Assalam o alaikum ${order.customer.name},`,
      "",
      `Order #${order.number} ki confirmation ka intezar hai.`,
      `Barah-e-karam "Haan" likh kar confirm karein, ya address change / cancel bata dein.`,
    ].join("\n");
  }
  // Unknown language: bilingual reminder
  if (!language || language === "en") {
    return [
      `Assalam o alaikum ${order.customer.name},`,
      "",
      `Order #${order.number} ki confirmation ka intezar hai. "Haan" / "Yes" likh kar confirm karein.`,
      "",
      `Hello ${order.customer.name}, we are still waiting to confirm order #${order.number}. Please reply "Yes" to confirm, or tell us if you need changes.`,
    ].join("\n");
  }
  return buildReminderMessage(ctx, "en");
}

export function buildConfirmedMessage(
  ctx: OrderMessageContext,
  language: CustomerLanguage,
  alreadyPacked: boolean,
): string {
  const { order } = ctx;
  if (language === "ur") {
    return alreadyPacked
      ? `شکریہ۔ آپ کا آرڈر #${order.number} تصدیق شدہ ہے اور تیاری جاری ہے۔`
      : `شکریہ۔ آپ کا آرڈر #${order.number} تصدیق ہو گیا ہے۔ ہم جلد تیاری شروع کریں گے۔`;
  }
  if (language === "roman_ur") {
    return alreadyPacked
      ? `Shukriya. Aap ka order #${order.number} confirm ho chuka hai aur taiyari jari hai.`
      : `Shukriya. Aap ka order #${order.number} confirm ho gaya hai. Hum jald taiyari shuru karenge.`;
  }
  return alreadyPacked
    ? `Thank you. Order #${order.number} is confirmed and is already being prepared.`
    : `Thank you. Order #${order.number} is confirmed. We will start preparing it shortly.`;
}

export function buildCancelledMessage(ctx: OrderMessageContext, language: CustomerLanguage): string {
  const { order } = ctx;
  if (language === "ur") {
    return `آپ کا آرڈر #${order.number} منسوخ کر دیا گیا ہے۔ اگر دوبارہ آرڈر کرنا ہو تو ہم حاضر ہیں۔`;
  }
  if (language === "roman_ur") {
    return `Aap ka order #${order.number} cancel kar diya gaya hai. Dobara order karna ho to hum hazir hain.`;
  }
  return `Order #${order.number} has been cancelled. You are welcome to place a new order anytime.`;
}

export function buildEscalationCustomerMessage(
  ctx: OrderMessageContext,
  language: CustomerLanguage,
): string {
  const { order } = ctx;
  if (language === "ur") {
    return `آپ کا پیغام موصول ہو گیا ہے (آرڈر #${order.number})۔ ہماری ٹیم جلد آپ سے رابطہ کرے گی۔`;
  }
  if (language === "roman_ur") {
    return `Aap ka message mil gaya hai (order #${order.number}). Hamari team jald aap se rabta karegi.`;
  }
  return `Thank you for your message about order #${order.number}. Someone from our team will contact you shortly.`;
}

export function buildAddressUpdatedMessage(
  ctx: OrderMessageContext,
  language: CustomerLanguage,
): string {
  const { order } = ctx;
  const lines = lineSummary(order);
  if (language === "ur") {
    return [
      `پتہ اپڈیٹ ہو گیا ہے آرڈر #${order.number} کے لیے:`,
      addressBlock(order, "ur"),
      "",
      lines,
      totalsBlock(order, "ur"),
      "",
      `براہِ کرم "ہاں" لکھ کر دوبارہ تصدیق کریں۔`,
    ].join("\n");
  }
  if (language === "roman_ur") {
    return [
      `Address update ho gaya hai order #${order.number} ke liye:`,
      addressBlock(order, "roman_ur"),
      "",
      lines,
      totalsBlock(order, "roman_ur"),
      "",
      `Barah-e-karam "Haan" likh kar dobara confirm karein.`,
    ].join("\n");
  }
  return [
    `We updated the delivery address for order #${order.number}:`,
    addressBlock(order, "en"),
    "",
    lines,
    totalsBlock(order, "en"),
    "",
    `Please reply "Yes" to confirm the order with this address.`,
  ].join("\n");
}

export type QuestionTopic = "total" | "items" | "address" | "payment" | "other";

export function buildQuestionAnswer(
  ctx: OrderMessageContext,
  language: CustomerLanguage,
  topic: QuestionTopic,
): string | null {
  if (topic === "other") return null;
  const { order } = ctx;
  const lines = lineSummary(order);

  if (topic === "total") {
    if (language === "ur") {
      return `آرڈر #${order.number}:\n${totalsBlock(order, "ur")}`;
    }
    if (language === "roman_ur") {
      return `Order #${order.number}:\n${totalsBlock(order, "roman_ur")}`;
    }
    return `For order #${order.number}:\n${totalsBlock(order, "en")}`;
  }

  if (topic === "items") {
    if (language === "ur") return `آرڈر #${order.number} کی اشیاء:\n${lines}`;
    if (language === "roman_ur") return `Order #${order.number} ki items:\n${lines}`;
    return `Items on order #${order.number}:\n${lines}`;
  }

  if (topic === "address") {
    if (language === "ur") return `آرڈر #${order.number} — ${addressBlock(order, "ur")}`;
    if (language === "roman_ur") return `Order #${order.number} — ${addressBlock(order, "roman_ur")}`;
    return `Order #${order.number} — ${addressBlock(order, "en")}`;
  }

  // payment
  if (language === "ur") {
    return `آرڈر #${order.number} کیش آن ڈیلیوری ہے۔ کل رقم: ${formatRs(orderTotal(order))}۔`;
  }
  if (language === "roman_ur") {
    return `Order #${order.number} Cash on Delivery hai. Kul: ${formatRs(orderTotal(order))}.`;
  }
  return `Order #${order.number} is Cash on Delivery. Total due: ${formatRs(orderTotal(order))}.`;
}

export function buildAdminEscalationMessage(input: {
  storeName: string;
  orderNumber: number;
  customerName: string;
  customerPhone: string;
  reason: string;
  customerMessage?: string | null;
}): string {
  const parts = [
    `Order #${input.orderNumber} needs attention (${input.storeName}).`,
    `Customer: ${input.customerName} · ${input.customerPhone}`,
    `Reason: ${input.reason}`,
  ];
  if (input.customerMessage?.trim()) {
    parts.push(`Message: ${input.customerMessage.trim().slice(0, 500)}`);
  }
  return parts.join("\n");
}

export function buildAdminNoReplyMessage(input: {
  storeName: string;
  orderNumber: number;
  customerName: string;
  customerPhone: string;
}): string {
  return [
    `Order #${input.orderNumber} — customer did not reply (${input.storeName}).`,
    `Customer: ${input.customerName} · ${input.customerPhone}`,
    `Marked as No reply. Please follow up when you can.`,
  ].join("\n");
}

export function buildMerchantCancelledCustomerMessage(
  ctx: OrderMessageContext,
  language: CustomerLanguage | null,
): string {
  if (language === "ur") {
    return `آپ کا آرڈر #${ctx.order.number} دکان کی جانب سے منسوخ کر دیا گیا ہے۔`;
  }
  if (language === "roman_ur") {
    return `Aap ka order #${ctx.order.number} dukaan ki taraf se cancel kar diya gaya hai.`;
  }
  if (language === "en") {
    return `Order #${ctx.order.number} was cancelled by the store.`;
  }
  return [
    `Aap ka order #${ctx.order.number} dukaan ki taraf se cancel kar diya gaya hai.`,
    `Order #${ctx.order.number} was cancelled by the store.`,
  ].join("\n");
}
