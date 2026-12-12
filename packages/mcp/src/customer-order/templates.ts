import { formatRs } from "../money";
import type { CustomerLanguage, ReplyBrief } from "./types";

function pick(
  language: CustomerLanguage,
  texts: { en: string; roman_ur: string; ur: string },
): string {
  return texts[language] ?? texts.roman_ur;
}

function productLabel(name: string, variant?: string): string {
  return variant && variant.trim() ? `${name} (${variant})` : name;
}

/** Fill a reply brief into a WhatsApp-ready template in the customer's language. */
export function renderReplyBrief(brief: ReplyBrief, language: CustomerLanguage): string {
  switch (brief.kind) {
    case "greeting":
      return pick(language, {
        en: `Assalam o Alaikum, I am the assistant for ${brief.storeName}. What would you like to order?`,
        roman_ur: `Assalam o Alaikum, main ${brief.storeName} ka assistant hoon. Aap kya order karna chahte hain?`,
        ur: `السلام علیکم، میں ${brief.storeName} کا اسسٹنٹ ہوں۔ آپ کیا آرڈر کرنا چاہتے ہیں؟`,
      });
    case "blocked":
      return pick(language, {
        en: "We can’t take cash-on-delivery orders from this number. Please contact the store.",
        roman_ur: "Is number se COD order nahi le sakte. Barah-e-karam dukaan se rabta karein.",
        ur: "اس نمبر سے کیش آن ڈیلیوری آرڈر نہیں لے سکتے۔ براہ کرم دکان سے رابطہ کریں۔",
      });
    case "ask_product":
      return pick(language, {
        en: "Which product would you like?",
        roman_ur: "Kaunsi cheez order karni hai?",
        ur: "کون سی چیز آرڈر کرنی ہے؟",
      });
    case "product_card": {
      const stockNote =
        brief.product.stock > 0
          ? pick(language, {
              en: `In stock: ${brief.product.stock}.`,
              roman_ur: `Stock ${brief.product.stock} hai.`,
              ur: `اسٹاک ${brief.product.stock} ہے۔`,
            })
          : "";
      const detail = brief.product.description
        ? ` ${brief.product.description}`
        : "";
      const ask =
        brief.ask === "variant"
          ? pick(language, {
              en: variantPrompt(brief.product, language),
              roman_ur: variantPrompt(brief.product, language),
              ur: variantPrompt(brief.product, language),
            })
          : pick(language, {
              en: "How many would you like?",
              roman_ur: "Kitne chahiye?",
              ur: "کتنے چاہییں؟",
            });
      return pick(language, {
        en: `${brief.product.name} is available for ${formatRs(brief.product.price)}.${detail} ${stockNote} ${ask}`.replace(
          /\s+/g,
          " ",
        ).trim(),
        roman_ur: `${brief.product.name} mojood hai, keemat ${formatRs(brief.product.price)}.${detail} ${stockNote} ${ask}`
          .replace(/\s+/g, " ")
          .trim(),
        ur: `${brief.product.name} دستیاب ہے، قیمت ${formatRs(brief.product.price)}.${detail} ${stockNote} ${ask}`
          .replace(/\s+/g, " ")
          .trim(),
      });
    }
    case "out_of_stock": {
      const alts =
        brief.alternatives.length > 0
          ? brief.alternatives
              .map((p) => `${p.name} (${formatRs(p.price)})`)
              .join(language === "en" ? ", " : ", ")
          : "";
      return pick(language, {
        en: alts
          ? `${brief.product.name} is out of stock. You can try: ${alts}. Which one?`
          : `${brief.product.name} is out of stock right now.`,
        roman_ur: alts
          ? `${brief.product.name} abhi khatam hai. Is ki jagah: ${alts}. Kaunsa dekhun?`
          : `${brief.product.name} abhi khatam hai.`,
        ur: alts
          ? `${brief.product.name} ابھی ختم ہے۔ اس کی جگہ: ${alts}۔ کون سا دیکھوں؟`
          : `${brief.product.name} ابھی ختم ہے۔`,
      });
    }
    case "suggestions": {
      const list = brief.products.map((p) => `${p.name} (${formatRs(p.price)})`).join(", ");
      return pick(language, {
        en: list
          ? `I couldn’t find an exact match for “${brief.query}”. Available: ${list}. Which one would you like?`
          : `I couldn’t find “${brief.query}”. What else can I help you order?`,
        roman_ur: list
          ? `Is naam se exact match nahi mila (“${brief.query}”). Abhi yeh available hai: ${list}. Kaunsa chahiye?`
          : `“${brief.query}” nahi mila. Aur kya order karna chahte hain?`,
        ur: list
          ? `“${brief.query}” کا درست میچ نہیں ملا۔ دستیاب: ${list}۔ کون سا چاہیے؟`
          : `“${brief.query}” نہیں ملا۔ اور کیا آرڈر کرنا ہے؟`,
      });
    }
    case "no_products":
      return pick(language, {
        en: "Nothing is in stock right now. Please check again later.",
        roman_ur: "Abhi stock mein kuch available nahi. Thori der baad try karein.",
        ur: "ابھی اسٹاک میں کچھ دستیاب نہیں۔ تھوڑی دیر بعد کوشش کریں۔",
      });
    case "ask_variant":
      return variantPrompt(brief.product, language);
    case "ask_qty":
      return pick(language, {
        en: `How many ${productLabel(brief.product.name, brief.variant)} would you like?`,
        roman_ur: `${productLabel(brief.product.name, brief.variant)} kitne chahiye?`,
        ur: `${productLabel(brief.product.name, brief.variant)} کتنے چاہییں؟`,
      });
    case "qty_too_high":
      return pick(language, {
        en: `Only ${brief.stock} ${brief.product.name} left. How many should I add?`,
        roman_ur: `Sirf ${brief.stock} ${brief.product.name} bache hain. Kitne add karun?`,
        ur: `صرف ${brief.stock} ${brief.product.name} باقی ہیں۔ کتنے شامل کروں؟`,
      });
    case "line_added":
      return pick(language, {
        en: `${productLabel(brief.product.name, brief.variant)} × ${brief.qty} added. Anything else?`,
        roman_ur: `${productLabel(brief.product.name, brief.variant)}, ${brief.qty} piece, add ho gaya. Aur kuch chahiye?`,
        ur: `${productLabel(brief.product.name, brief.variant)}، ${brief.qty} پیس شامل ہو گیا۔ اور کچھ چاہیے؟`,
      });
    case "ask_more_items":
      return pick(language, {
        en: "Anything else?",
        roman_ur: "Aur kuch chahiye?",
        ur: "اور کچھ چاہیے؟",
      });
    case "reuse_details":
      return pick(language, {
        en: `Last time you used ${brief.previous.name}, ${brief.previous.address}, ${brief.previous.city}. Use the same details?`,
        roman_ur: `Pichli dafa aap ne ${brief.previous.name}, ${brief.previous.address}, ${brief.previous.city} diya tha. Wahi details rakhun?`,
        ur: `پچھلی بار آپ نے ${brief.previous.name}، ${brief.previous.address}، ${brief.previous.city} دیا تھا۔ وہی تفصیلات رکھوں؟`,
      });
    case "ask_name":
      return pick(language, {
        en: "What name should we put on the parcel?",
        roman_ur: "Parcel par kis ka naam likhun?",
        ur: "پارسل پر کس کا نام لکھوں؟",
      });
    case "ask_city": {
      const tip = brief.suggestion
        ? pick(language, {
            en: ` Did you mean ${brief.suggestion}?`,
            roman_ur: ` Kya ${brief.suggestion} meant tha?`,
            ur: ` کیا ${brief.suggestion} مراد تھا؟`,
          })
        : "";
      return pick(language, {
        en: `Which city for delivery?${tip}`,
        roman_ur: `Delivery kis shehar mein hai?${tip}`,
        ur: `ڈیلیوری کس شہر میں ہے؟${tip}`,
      });
    }
    case "ask_address":
      return pick(language, {
        en: "Please share the full delivery address (house/street).",
        roman_ur: "Poora delivery address likh dein (ghar/street).",
        ur: "براہ کرم پورا ڈیلیوری ایڈریس لکھیں (گھر/گلی)۔",
      });
    case "address_too_thin":
      return pick(language, {
        en: "Please also include the house or street number.",
        roman_ur: "Address mein ghar ya street number bhi likh dein.",
        ur: "ایڈریس میں گھر یا گلی نمبر بھی لکھ دیں۔",
      });
    case "summary": {
      if (brief.limitError === "min_order") {
        return pick(language, {
          en: `Minimum order is ${formatRs(brief.limitAmount ?? 0)}. Please add more items.`,
          roman_ur: `Minimum order ${formatRs(brief.limitAmount ?? 0)} hai. Thora aur add karein.`,
          ur: `کم از کم آرڈر ${formatRs(brief.limitAmount ?? 0)} ہے۔ تھوڑا اور شامل کریں۔`,
        });
      }
      if (brief.limitError === "cod_limit") {
        return pick(language, {
          en: `Cash on delivery is available up to ${formatRs(brief.limitAmount ?? 0)}. Please reduce the order.`,
          roman_ur: `COD ${formatRs(brief.limitAmount ?? 0)} tak available hai. Order kam karein.`,
          ur: `کیش آن ڈیلیوری ${formatRs(brief.limitAmount ?? 0)} تک دستیاب ہے۔ آرڈر کم کریں۔`,
        });
      }
      const items = brief.lines
        .map(
          (l) =>
            `${productLabel(l.name, l.variant)} x${l.qty} = ${formatRs(l.qty * l.unitPrice)}`,
        )
        .join(language === "ur" ? "۔ " : ". ");
      return pick(language, {
        en: `Please confirm once: ${items}. Delivery ${formatRs(brief.deliveryFee)}. Total ${formatRs(brief.total)}. ${brief.name}, ${brief.phone}, ${brief.address}, ${brief.city}. Place this order?`,
        roman_ur: `Order confirm karne se pehle: ${items}. Delivery ${formatRs(brief.deliveryFee)}. Total ${formatRs(brief.total)}. ${brief.name}, ${brief.phone}, ${brief.address}, ${brief.city}. Yeh order place kar dun?`,
        ur: `تصدیق کریں: ${items}۔ ڈیلیوری ${formatRs(brief.deliveryFee)}۔ کل ${formatRs(brief.total)}۔ ${brief.name}، ${brief.phone}، ${brief.address}، ${brief.city}۔ یہ آرڈر کر دوں؟`,
      });
    }
    case "placed":
      return pick(language, {
        en: `Thank you. Your order #${brief.orderNumber} is placed. Please pay cash to the rider.`,
        roman_ur: `Shukriya. Aap ka order #${brief.orderNumber} place ho gaya hai. Cash rider ko dena hoga.`,
        ur: `شکریہ۔ آپ کا آرڈر #${brief.orderNumber} ہو گیا ہے۔ کیش رائیڈر کو دینا ہوگا۔`,
      });
    case "cancelled":
      return pick(language, {
        en: "Okay, I’ve cancelled this order. Message again whenever you want.",
        roman_ur: "Theek hai, order cancel kar diya. Jab chahen dobara message kar dein.",
        ur: "ٹھیک ہے، آرڈر منسوخ کر دیا۔ جب چاہیں دوبارہ میسج کر دیں۔",
      });
    case "stale_reset":
      return pick(language, {
        en: "Your earlier order draft expired. Let’s start a new one — what would you like?",
        roman_ur: "Pichla order adhoora reh gaya tha, naya shuru karte hain. Kya order karna hai?",
        ur: "پچھلا آرڈر ادھورا رہ گیا تھا۔ نیا شروع کرتے ہیں۔ کیا آرڈر کرنا ہے؟",
      });
    case "unrelated":
      return pick(language, {
        en: `${brief.note ? `${brief.note} ` : ""}What would you like to order?`,
        roman_ur: `${brief.note ? `${brief.note} ` : ""}Aap kya order karna chahte hain?`,
        ur: `${brief.note ? `${brief.note} ` : ""}آپ کیا آرڈر کرنا چاہتے ہیں؟`,
      });
    case "type_text":
      return pick(language, {
        en: "Please type your message in text so I can help with the order.",
        roman_ur: "Barah-e-karam text mein likh dein taake order help kar sakun.",
        ur: "براہ کرم ٹیکسٹ میں لکھیں تاکہ آرڈر میں مدد کر سکوں۔",
      });
    case "error":
      return brief.message;
    default: {
      const _exhaustive: never = brief;
      return String(_exhaustive);
    }
  }
}

function variantPrompt(
  product: { name: string; colors: Array<{ name: string }>; sizes: string[] },
  language: CustomerLanguage,
): string {
  const colors = product.colors.map((c) => c.name).filter(Boolean);
  const sizes = product.sizes ?? [];
  const parts: string[] = [];
  if (colors.length) parts.push(colors.join(", "));
  if (sizes.length) parts.push(sizes.join(", "));
  const options = parts.join(" · ");
  return pick(language, {
    en: `Which option for ${product.name}? (${options})`,
    roman_ur: `${product.name} ke liye kaunsa option? (${options})`,
    ur: `${product.name} کے لیے کون سا آپشن؟ (${options})`,
  });
}
