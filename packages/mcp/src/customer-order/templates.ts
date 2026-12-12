import { formatRs } from "../money";
import type { CustomerLanguage, ReplyBrief } from "./types";

function pick(
  language: CustomerLanguage,
  texts: { en: string; roman_ur: string; ur: string },
): string {
  return texts[language] ?? texts.en;
}

function productLabel(name: string, variant?: string): string {
  return variant && variant.trim() ? `${name} (${variant})` : name;
}

function catalogLine(product: { name: string; price: number; description: string }): string {
  const desc = product.description?.trim();
  const head = `• ${product.name} — ${formatRs(product.price)}`;
  return desc ? `${head}\n  ${desc}` : head;
}

/** Blank line between products so WhatsApp lists stay readable. */
function catalogList(products: Array<{ name: string; price: number; description: string }>): string {
  return products.map(catalogLine).join("\n\n");
}

/**
 * Join WhatsApp lines. Empty strings are kept as blank lines.
 * null / false / undefined are dropped.
 */
function joinLines(...parts: Array<string | false | null | undefined>): string {
  return parts.filter((p): p is string => typeof p === "string").join("\n");
}

/** Fill a reply brief into a clear, professional WhatsApp reply. */
export function renderReplyBrief(brief: ReplyBrief, language: CustomerLanguage): string {
  switch (brief.kind) {
    case "greeting":
      return pick(language, {
        en: joinLines(
          `Hello, thank you for contacting ${brief.storeName}.`,
          "",
          "I am the store assistant.",
          "",
          "What would you like to order?",
        ),
        roman_ur: joinLines(
          `Assalam o Alaikum, ${brief.storeName} mein khush amdeed.`,
          "",
          "Main store assistant hoon.",
          "",
          "Aap kya order karna chahte hain?",
        ),
        ur: joinLines(
          `السلام علیکم، ${brief.storeName} میں خوش آمدید۔`,
          "",
          "میں اسٹور اسسٹنٹ ہوں۔",
          "",
          "آپ کیا آرڈر کرنا چاہتے ہیں؟",
        ),
      });

    case "blocked":
      return pick(language, {
        en: joinLines(
          "We are unable to accept cash-on-delivery orders from this number.",
          "",
          "Please contact the store directly for help.",
        ),
        roman_ur: joinLines(
          "Is number se cash on delivery order nahi le sakte.",
          "",
          "Barah-e-karam seedha dukaan se rabta karein.",
        ),
        ur: joinLines(
          "اس نمبر سے کیش آن ڈیلیوری آرڈر قبول نہیں کر سکتے۔",
          "",
          "براہ کرم براہِ راست دکان سے رابطہ کریں۔",
        ),
      });

    case "ask_product":
      return pick(language, {
        en: joinLines("Which product would you like to order?", "", "You can reply with the product name."),
        roman_ur: joinLines("Kaunsa product order karna hai?", "", "Product ka naam likh dein."),
        ur: joinLines("کون سا پروڈکٹ آرڈر کرنا ہے؟", "", "پروڈکٹ کا نام لکھ دیں۔"),
      });

    case "product_card": {
      const detail = brief.product.description?.trim() || null;
      const ask =
        brief.ask === "variant"
          ? variantPrompt(brief.product, language)
          : pick(language, {
              en: "How many would you like?",
              roman_ur: "Kitni quantity chahiye?",
              ur: "کتنی تعداد چاہیے؟",
            });
      return pick(language, {
        en: joinLines(brief.product.name, "", `Price: ${formatRs(brief.product.price)}`, detail, "", ask),
        roman_ur: joinLines(
          brief.product.name,
          "",
          `Qeemat: ${formatRs(brief.product.price)}`,
          detail,
          "",
          ask,
        ),
        ur: joinLines(brief.product.name, "", `قیمت: ${formatRs(brief.product.price)}`, detail, "", ask),
      });
    }

    case "out_of_stock": {
      const alts = catalogList(brief.alternatives);
      return pick(language, {
        en: joinLines(
          `${brief.product.name} is currently unavailable.`,
          "",
          alts ? "You can choose one of these instead:" : null,
          alts ? "" : null,
          alts || null,
          "",
          alts ? "Reply with the name you want." : "Please tell me another product name.",
        ),
        roman_ur: joinLines(
          `${brief.product.name} abhi available nahi hai.`,
          "",
          alts ? "In mein se koi choose kar sakte hain:" : null,
          alts ? "" : null,
          alts || null,
          "",
          alts ? "Jo chahiye us ka naam likh dein." : "Koi aur product bata dein.",
        ),
        ur: joinLines(
          `${brief.product.name} فی الحال دستیاب نہیں ہے۔`,
          "",
          alts ? "ان میں سے کوئی منتخب کر سکتے ہیں:" : null,
          alts ? "" : null,
          alts || null,
          "",
          alts ? "جو چاہیے اس کا نام لکھیں۔" : "براہ کرم کوئی اور پروڈکٹ بتائیں۔",
        ),
      });
    }

    case "catalog": {
      const list = catalogList(brief.products);
      return pick(language, {
        en: joinLines("Here is what we have available:", "", list, "", "Reply with the name you want."),
        roman_ur: joinLines(
          "Yeh products available hain:",
          "",
          list,
          "",
          "Jo chahiye us ka naam likh dein.",
        ),
        ur: joinLines("یہ پروڈکٹس دستیاب ہیں:", "", list, "", "جو چاہیے اس کا نام لکھیں۔"),
      });
    }

    case "suggestions": {
      const list = catalogList(brief.products);
      const missing = brief.mode === "alternatives";
      return pick(language, {
        en: joinLines(
          missing
            ? `We don't have “${brief.query}”.`
            : `Here are the closest matches for “${brief.query}”:`,
          "",
          missing ? "You can choose one of these:" : null,
          missing ? "" : null,
          list,
          "",
          "Reply with the name you want.",
        ),
        roman_ur: joinLines(
          missing
            ? `“${brief.query}” available nahi hai.`
            : `“${brief.query}” ke qareebi options:`,
          "",
          missing ? "In mein se choose kar sakte hain:" : null,
          missing ? "" : null,
          list,
          "",
          "Jo chahiye us ka naam likh dein.",
        ),
        ur: joinLines(
          missing ? `“${brief.query}” دستیاب نہیں ہے۔` : `“${brief.query}” کے قریبی آپشنز:`,
          "",
          missing ? "ان میں سے منتخب کر سکتے ہیں:" : null,
          missing ? "" : null,
          list,
          "",
          "جو چاہیے اس کا نام لکھیں۔",
        ),
      });
    }

    case "no_products":
      return pick(language, {
        en: joinLines(
          "Nothing is available right now.",
          "",
          "Please check again later.",
        ),
        roman_ur: joinLines(
          "Abhi kuch available nahi.",
          "",
          "Thori der baad dobara try karein.",
        ),
        ur: joinLines("ابھی کچھ دستیاب نہیں۔", "", "تھوڑی دیر بعد دوبارہ کوشش کریں۔"),
      });

    case "ask_variant":
      return variantPrompt(brief.product, language);

    case "ask_qty":
      return pick(language, {
        en: joinLines(
          productLabel(brief.product.name, brief.variant),
          "",
          "How many would you like?",
        ),
        roman_ur: joinLines(
          productLabel(brief.product.name, brief.variant),
          "",
          "Kitni quantity chahiye?",
        ),
        ur: joinLines(productLabel(brief.product.name, brief.variant), "", "کتنی تعداد چاہیے؟"),
      });

    case "qty_too_high":
      return pick(language, {
        en: joinLines(
          `Only ${brief.stock} unit(s) of ${brief.product.name} are left.`,
          "",
          "How many should I add?",
        ),
        roman_ur: joinLines(
          `${brief.product.name} ke sirf ${brief.stock} unit bache hain.`,
          "",
          "Kitne add karun?",
        ),
        ur: joinLines(
          `${brief.product.name} کے صرف ${brief.stock} یونٹ باقی ہیں۔`,
          "",
          "کتنے شامل کروں؟",
        ),
      });

    case "line_added":
      return pick(language, {
        en: joinLines(
          `Added: ${productLabel(brief.product.name, brief.variant)} × ${brief.qty}.`,
          "",
          "Would you like anything else?",
        ),
        roman_ur: joinLines(
          `Add ho gaya: ${productLabel(brief.product.name, brief.variant)} × ${brief.qty}.`,
          "",
          "Aur kuch chahiye?",
        ),
        ur: joinLines(
          `شامل ہو گیا: ${productLabel(brief.product.name, brief.variant)} × ${brief.qty}۔`,
          "",
          "اور کچھ چاہیے؟",
        ),
      });

    case "ask_more_items":
      return pick(language, {
        en: joinLines("Would you like to add anything else?", "", "Reply YES or NO."),
        roman_ur: joinLines("Aur kuch add karna hai?", "", "YES ya NO likh dein."),
        ur: joinLines("اور کچھ شامل کرنا ہے؟", "", "YES یا NO لکھیں۔"),
      });

    case "reuse_details":
      return pick(language, {
        en: joinLines(
          "We found your previous delivery details:",
          "",
          brief.previous.name,
          `${brief.previous.address}, ${brief.previous.city}`,
          "",
          "Should we use the same details?",
          "",
          "Reply YES or NO.",
        ),
        roman_ur: joinLines(
          "Pichli delivery details mil gayi hain:",
          "",
          brief.previous.name,
          `${brief.previous.address}, ${brief.previous.city}`,
          "",
          "Wahi details use karein?",
          "",
          "YES ya NO likh dein.",
        ),
        ur: joinLines(
          "پچھلی ڈیلیوری تفصیلات مل گئیں:",
          "",
          brief.previous.name,
          `${brief.previous.address}، ${brief.previous.city}`,
          "",
          "کیا وہی تفصیلات استعمال کریں؟",
          "",
          "YES یا NO لکھیں۔",
        ),
      });

    case "ask_name":
      return pick(language, {
        en: joinLines("What name should appear on the parcel?", "", "Please reply with the full name."),
        roman_ur: joinLines("Parcel par kis naam se bhejein?", "", "Poora naam likh dein."),
        ur: joinLines("پارسل پر کون سا نام لکھا جائے؟", "", "براہ کرم پورا نام لکھیں۔"),
      });

    case "ask_city": {
      const tip = brief.suggestion
        ? pick(language, {
            en: `Did you mean ${brief.suggestion}?`,
            roman_ur: `Kya aapka matlab ${brief.suggestion} tha?`,
            ur: `کیا آپ کی مراد ${brief.suggestion} تھی؟`,
          })
        : null;
      return pick(language, {
        en: joinLines("Which city should we deliver to?", tip ? "" : null, tip),
        roman_ur: joinLines("Delivery kis shehar mein hai?", tip ? "" : null, tip),
        ur: joinLines("ڈیلیوری کس شہر میں کرنی ہے؟", tip ? "" : null, tip),
      });
    }

    case "ask_address":
      return pick(language, {
        en: joinLines(
          "Please share the full delivery address.",
          "",
          "Include the house or street number.",
        ),
        roman_ur: joinLines(
          "Barah-e-karam poora delivery address likh dein.",
          "",
          "Ghar ya street number bhi shamil karein.",
        ),
        ur: joinLines(
          "براہ کرم پورا ڈیلیوری ایڈریس لکھیں۔",
          "",
          "گھر یا گلی نمبر بھی شامل کریں۔",
        ),
      });

    case "address_too_thin":
      return pick(language, {
        en: joinLines(
          "That address looks incomplete.",
          "",
          "Please include the house or street number as well.",
        ),
        roman_ur: joinLines(
          "Address mukammal nahi lagta.",
          "",
          "Ghar ya street number bhi likh dein.",
        ),
        ur: joinLines("ایڈریس نامکمل لگتا ہے۔", "", "گھر یا گلی نمبر بھی لکھ دیں۔"),
      });

    case "summary": {
      if (brief.limitError === "min_order") {
        return pick(language, {
          en: joinLines(
            `The minimum order amount is ${formatRs(brief.limitAmount ?? 0)}.`,
            "",
            "Please add more items to continue.",
          ),
          roman_ur: joinLines(
            `Minimum order ${formatRs(brief.limitAmount ?? 0)} hai.`,
            "",
            "Continue karne ke liye thora aur add karein.",
          ),
          ur: joinLines(
            `کم از کم آرڈر ${formatRs(brief.limitAmount ?? 0)} ہے۔`,
            "",
            "جاری رکھنے کے لیے تھوڑا اور شامل کریں۔",
          ),
        });
      }
      if (brief.limitError === "cod_limit") {
        return pick(language, {
          en: joinLines(
            `Cash on delivery is available up to ${formatRs(brief.limitAmount ?? 0)}.`,
            "",
            "Please reduce the order total.",
          ),
          roman_ur: joinLines(
            `Cash on delivery ${formatRs(brief.limitAmount ?? 0)} tak available hai.`,
            "",
            "Order total kam karein.",
          ),
          ur: joinLines(
            `کیش آن ڈیلیوری ${formatRs(brief.limitAmount ?? 0)} تک دستیاب ہے۔`,
            "",
            "آرڈر کی رقم کم کریں۔",
          ),
        });
      }
      const items = brief.lines
        .map(
          (l) =>
            `• ${productLabel(l.name, l.variant)} × ${l.qty} — ${formatRs(l.qty * l.unitPrice)}`,
        )
        .join("\n");
      return pick(language, {
        en: joinLines(
          "Please confirm your order:",
          "",
          items,
          "",
          `Delivery: ${formatRs(brief.deliveryFee)}`,
          `Total (Cash on Delivery): ${formatRs(brief.total)}`,
          "",
          "Deliver to:",
          brief.name,
          brief.phone,
          `${brief.address}, ${brief.city}`,
          "",
          "Reply YES to place this order.",
        ),
        roman_ur: joinLines(
          "Barah-e-karam order confirm karein:",
          "",
          items,
          "",
          `Delivery: ${formatRs(brief.deliveryFee)}`,
          `Total (Cash on Delivery): ${formatRs(brief.total)}`,
          "",
          "Delivery details:",
          brief.name,
          brief.phone,
          `${brief.address}, ${brief.city}`,
          "",
          "Order place karne ke liye YES likh dein.",
        ),
        ur: joinLines(
          "براہ کرم اپنے آرڈر کی تصدیق کریں:",
          "",
          items,
          "",
          `ڈیلیوری: ${formatRs(brief.deliveryFee)}`,
          `کل (کیش آن ڈیلیوری): ${formatRs(brief.total)}`,
          "",
          "ڈیلیوری تفصیلات:",
          brief.name,
          brief.phone,
          `${brief.address}، ${brief.city}`,
          "",
          "آرڈر کرنے کے لیے YES لکھیں۔",
        ),
      });
    }

    case "placed":
      return pick(language, {
        en: joinLines(
          `Thank you. Your order #${brief.orderNumber} has been placed.`,
          "",
          "Please keep cash ready for the rider on delivery.",
        ),
        roman_ur: joinLines(
          `Shukriya. Aap ka order #${brief.orderNumber} place ho gaya hai.`,
          "",
          "Delivery par rider ko cash ready rakhein.",
        ),
        ur: joinLines(
          `شکریہ۔ آپ کا آرڈر #${brief.orderNumber} ہو گیا ہے۔`,
          "",
          "ڈیلیوری پر رائیڈر کے لیے کیش تیار رکھیں۔",
        ),
      });

    case "cancelled":
      return pick(language, {
        en: joinLines(
          "Understood. I have cancelled this order.",
          "",
          "You can message again anytime to start a new one.",
        ),
        roman_ur: joinLines(
          "Theek hai. Yeh order cancel kar diya.",
          "",
          "Naya order ke liye kisi bhi waqt message kar dein.",
        ),
        ur: joinLines(
          "سمجھ گیا۔ یہ آرڈر منسوخ کر دیا گیا۔",
          "",
          "نیا آرڈر کسی بھی وقت میسج کر کے شروع کر سکتے ہیں۔",
        ),
      });

    case "stale_reset":
      return pick(language, {
        en: joinLines(
          "Your previous order draft expired.",
          "",
          "Let’s start fresh — what would you like to order?",
        ),
        roman_ur: joinLines(
          "Pichla order draft expire ho gaya tha.",
          "",
          "Naya shuru karte hain — kya order karna chahte hain?",
        ),
        ur: joinLines(
          "پچھلا آرڈر ڈرافٹ ختم ہو گیا تھا۔",
          "",
          "نیا شروع کرتے ہیں — آپ کیا آرڈر کرنا چاہتے ہیں؟",
        ),
      });

    case "unrelated":
      return pick(language, {
        en: joinLines(
          brief.note ?? null,
          brief.note ? "" : null,
          "I can help you place an order.",
          "",
          "Which product would you like?",
        ),
        roman_ur: joinLines(
          brief.note ?? null,
          brief.note ? "" : null,
          "Main order place karne mein madad kar sakta hoon.",
          "",
          "Kaunsa product chahiye?",
        ),
        ur: joinLines(
          brief.note ?? null,
          brief.note ? "" : null,
          "میں آرڈر کرنے میں مدد کر سکتا ہوں۔",
          "",
          "کون سا پروڈکٹ چاہیے؟",
        ),
      });

    case "type_text":
      return pick(language, {
        en: joinLines(
          "Please send a text message.",
          "",
          "Then I can help with your order.",
        ),
        roman_ur: joinLines(
          "Barah-e-karam text message bhejain.",
          "",
          "Phir order mein madad kar sakun ga.",
        ),
        ur: joinLines("براہ کرم ٹیکسٹ میسج بھیجیں۔", "", "پھر آرڈر میں مدد کر سکوں گا۔"),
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
  if (colors.length) parts.push(`Colour: ${colors.join(", ")}`);
  if (sizes.length) parts.push(`Size: ${sizes.join(", ")}`);
  const options = parts.join("\n");
  return pick(language, {
    en: joinLines(`Please choose an option for ${product.name}:`, "", options),
    roman_ur: joinLines(`${product.name} ke liye option choose karein:`, "", options),
    ur: joinLines(`${product.name} کے لیے آپشن منتخب کریں:`, "", options),
  });
}
