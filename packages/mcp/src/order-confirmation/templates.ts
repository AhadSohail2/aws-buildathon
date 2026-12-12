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
      `Total (Cash on Delivery): ${formatRs(total)}`,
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

/** First outreach in polite English (default before the customer’s language is known). */
export function buildInitialConfirmationMessage(ctx: OrderMessageContext): string {
  const { storeName, order } = ctx;
  const lines = lineSummary(order);
  return [
    `Hello ${order.customer.name},`,
    "",
    `Thank you for ordering from ${storeName}.`,
    `Order #${order.number}`,
    "",
    lines,
    "",
    totalsBlock(order, "en"),
    "",
    addressBlock(order, "en"),
    "",
    "Reply YES to confirm this order.",
  ].join("\n");
}

export function buildReminderMessage(ctx: OrderMessageContext, language?: CustomerLanguage | null): string {
  const { order } = ctx;
  if (language === "ur") {
    return [
      `السلام علیکم ${order.customer.name}،`,
      "",
      `آرڈر #${order.number} کی تصدیق ابھی باقی ہے۔`,
      "",
      `براہِ کرم YES لکھ کر تصدیق کریں۔`,
      `پتہ تبدیل یا منسوخ کرنا ہو تو یہاں جواب دیں۔`,
    ].join("\n");
  }
  if (language === "roman_ur") {
    return [
      `Assalam o Alaikum ${order.customer.name},`,
      "",
      `Order #${order.number} ki confirmation abhi pending hai.`,
      "",
      `Barah-e-karam YES likh kar confirm karein.`,
      `Address change ya cancel karna ho to yahan jawab dein.`,
    ].join("\n");
  }
  return [
    `Hello ${order.customer.name},`,
    "",
    `We are still waiting for confirmation on order #${order.number}.`,
    "",
    `Please reply YES to confirm.`,
    `If you need any changes, reply here.`,
  ].join("\n");
}

export function buildConfirmedMessage(
  ctx: OrderMessageContext,
  language: CustomerLanguage,
  alreadyPacked: boolean,
): string {
  const { order } = ctx;
  if (language === "ur") {
    return alreadyPacked
      ? [
          `شکریہ۔ آپ کا آرڈر #${order.number} تصدیق ہو چکا ہے۔`,
          "",
          "تیاری جاری ہے۔",
        ].join("\n")
      : [
          `شکریہ۔ آپ کا آرڈر #${order.number} تصدیق ہو گیا ہے۔`,
          "",
          "ہم جلد تیاری شروع کریں گے۔",
        ].join("\n");
  }
  if (language === "roman_ur") {
    return alreadyPacked
      ? [
          `Shukriya. Aap ka order #${order.number} confirm ho chuka hai.`,
          "",
          "Preparation jari hai.",
        ].join("\n")
      : [
          `Shukriya. Aap ka order #${order.number} confirm ho gaya hai.`,
          "",
          "Hum jald preparation shuru karenge.",
        ].join("\n");
  }
  return alreadyPacked
    ? [
        `Thank you. Order #${order.number} is confirmed.`,
        "",
        "It is already being prepared.",
      ].join("\n")
    : [
        `Thank you. Order #${order.number} is confirmed.`,
        "",
        "We will start preparing it shortly.",
      ].join("\n");
}

export function buildCancelledMessage(ctx: OrderMessageContext, language: CustomerLanguage): string {
  const { order } = ctx;
  if (language === "ur") {
    return [
      `آپ کا آرڈر #${order.number} منسوخ کر دیا گیا ہے۔`,
      "",
      "اگر دوبارہ آرڈر کرنا ہو تو ہم حاضر ہیں۔",
    ].join("\n");
  }
  if (language === "roman_ur") {
    return [
      `Aap ka order #${order.number} cancel kar diya gaya hai.`,
      "",
      "Dobara order karna ho to hum hazir hain.",
    ].join("\n");
  }
  return [
    `Order #${order.number} has been cancelled.`,
    "",
    "You are welcome to place a new order anytime.",
  ].join("\n");
}

export function buildEscalationCustomerMessage(
  ctx: OrderMessageContext,
  language: CustomerLanguage,
): string {
  const { order } = ctx;
  if (language === "ur") {
    return [
      `آپ کا پیغام موصول ہو گیا ہے (آرڈر #${order.number})۔`,
      "",
      "ہماری ٹیم جلد آپ سے رابطہ کرے گی۔",
    ].join("\n");
  }
  if (language === "roman_ur") {
    return [
      `Aap ka message mil gaya hai (order #${order.number}).`,
      "",
      "Hamari team jald aap se rabta karegi.",
    ].join("\n");
  }
  return [
    `Thank you for your message about order #${order.number}.`,
    "",
    "Someone from our team will contact you shortly.",
  ].join("\n");
}

export function buildAddressUpdatedMessage(
  ctx: OrderMessageContext,
  language: CustomerLanguage,
): string {
  const { order } = ctx;
  const lines = lineSummary(order);
  if (language === "ur") {
    return [
      `آرڈر #${order.number} کا پتہ اپڈیٹ ہو گیا ہے:`,
      "",
      addressBlock(order, "ur"),
      "",
      lines,
      "",
      totalsBlock(order, "ur"),
      "",
      `براہِ کرم YES لکھ کر دوبارہ تصدیق کریں۔`,
    ].join("\n");
  }
  if (language === "roman_ur") {
    return [
      `Order #${order.number} ka address update ho gaya hai:`,
      "",
      addressBlock(order, "roman_ur"),
      "",
      lines,
      "",
      totalsBlock(order, "roman_ur"),
      "",
      `Barah-e-karam YES likh kar dobara confirm karein.`,
    ].join("\n");
  }
  return [
    `We updated the delivery address for order #${order.number}:`,
    "",
    addressBlock(order, "en"),
    "",
    lines,
    "",
    totalsBlock(order, "en"),
    "",
    `Please reply YES to confirm the order with this address.`,
  ].join("\n");
}

export type QuestionTopic =
  | "total"
  | "items"
  | "address"
  | "payment"
  | "hold"
  | "cancel_hint"
  | "other";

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
      return [`آرڈر #${order.number}:`, "", totalsBlock(order, "ur")].join("\n");
    }
    if (language === "roman_ur") {
      return [`Order #${order.number}:`, "", totalsBlock(order, "roman_ur")].join("\n");
    }
    return [`For order #${order.number}:`, "", totalsBlock(order, "en")].join("\n");
  }

  if (topic === "items") {
    if (language === "ur") {
      return [`آرڈر #${order.number} کی اشیاء:`, "", lines].join("\n");
    }
    if (language === "roman_ur") {
      return [`Order #${order.number} ki items:`, "", lines].join("\n");
    }
    return [`Items on order #${order.number}:`, "", lines].join("\n");
  }

  if (topic === "address") {
    if (language === "ur") {
      return [`آرڈر #${order.number}`, "", addressBlock(order, "ur")].join("\n");
    }
    if (language === "roman_ur") {
      return [`Order #${order.number}`, "", addressBlock(order, "roman_ur")].join("\n");
    }
    return [`Order #${order.number}`, "", addressBlock(order, "en")].join("\n");
  }

  if (topic === "hold") {
    if (language === "ur") {
      return [
        `آرڈر #${order.number} ابھی تصدیق شدہ نہیں ہے۔`,
        "",
        "YES لکھیں تو ہم تیاری شروع کریں گے۔",
        "ڈیلیوری پیکنگ کے بعد شروع ہوتی ہے۔",
      ].join("\n");
    }
    if (language === "roman_ur") {
      return [
        `Order #${order.number} abhi confirm nahi hua.`,
        "",
        "YES likhein to hum preparation shuru karenge.",
        "Delivery packing ke baad start hoti hai.",
      ].join("\n");
    }
    return [
      `Order #${order.number} is not confirmed yet.`,
      "",
      "Reply YES and we will start preparing it.",
      "Delivery starts after it is packed.",
    ].join("\n");
  }

  if (topic === "cancel_hint") {
    if (language === "ur") {
      return [
        `اگر آرڈر #${order.number} منسوخ کرنا ہے تو CANCEL لکھیں۔`,
        "",
        "اگر آرڈر چاہیے تو YES لکھیں۔",
      ].join("\n");
    }
    if (language === "roman_ur") {
      return [
        `Agar order #${order.number} cancel karna hai to CANCEL likhein.`,
        "",
        "Order chahiye to YES likhein.",
      ].join("\n");
    }
    return [
      `To cancel order #${order.number}, reply CANCEL.`,
      "",
      "Reply YES if you still want it.",
    ].join("\n");
  }

  if (language === "ur") {
    return [
      `آرڈر #${order.number} کیش آن ڈیلیوری ہے۔`,
      "",
      `کل رقم: ${formatRs(orderTotal(order))}۔`,
    ].join("\n");
  }
  if (language === "roman_ur") {
    return [
      `Order #${order.number} Cash on Delivery hai.`,
      "",
      `Total: ${formatRs(orderTotal(order))}.`,
    ].join("\n");
  }
  return [
    `Order #${order.number} is Cash on Delivery.`,
    "",
    `Total due: ${formatRs(orderTotal(order))}.`,
  ].join("\n");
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
    `Order #${input.orderNumber} needs your attention (${input.storeName}).`,
    "",
    `Customer: ${input.customerName} · ${input.customerPhone}`,
    `Reason: ${input.reason}`,
  ];
  if (input.customerMessage?.trim()) {
    parts.push("", `Customer message: ${input.customerMessage.trim().slice(0, 500)}`);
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
    `Order #${input.orderNumber} — no customer reply yet (${input.storeName}).`,
    "",
    `Customer: ${input.customerName} · ${input.customerPhone}`,
    "",
    "Marked as No reply. Please follow up when you can.",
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
  return `Order #${ctx.order.number} was cancelled by the store.`;
}
