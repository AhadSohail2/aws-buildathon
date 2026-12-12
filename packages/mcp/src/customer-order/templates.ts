import { formatRs } from "../money";
import type { CustomerLanguage, OrderStatusFact, ReplyBrief } from "./types";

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

    case "order_status":
      return renderOrderStatus(brief.order, language);

    case "no_order_status":
      return pick(language, {
        en: joinLines(
          "I could not find an order on this number yet.",
          "",
          "If you already ordered, share the order number, or tell me what you would like to order.",
        ),
        roman_ur: joinLines(
          "Is number par abhi koi order nahi mila.",
          "",
          "Agar pehle order kiya hai to order number bhejain, ya naya order bata dein.",
        ),
        ur: joinLines(
          "اس نمبر پر ابھی کوئی آرڈر نہیں ملا۔",
          "",
          "اگر پہلے آرڈر کیا ہے تو آرڈر نمبر بھیجیں، یا نیا آرڈر بتائیں۔",
        ),
      });

    case "offer_owner":
      return pick(language, {
        en: joinLines(
          brief.order
            ? `I already shared the latest update for order #${brief.order.number}.`
            : "I already shared the latest update I have.",
          "",
          "Would you like to talk with the store owner?",
          "",
          "Reply YES and I will share your details with them. They will contact you soon.",
        ),
        roman_ur: joinLines(
          brief.order
            ? `Order #${brief.order.number} ka latest update main pehle bhej chuka hoon.`
            : "Jo latest update mere paas thi woh pehle bhej chuka hoon.",
          "",
          "Kya aap store owner se baat karna chahte hain?",
          "",
          "YES likhein — main aap ki details owner ko bhej dunga. Woh jald rabta karenge.",
        ),
        ur: joinLines(
          brief.order
            ? `آرڈر #${brief.order.number} کی تازہ ترین معلومات میں پہلے بھیج چکا ہوں۔`
            : "جو تازہ ترین معلومات میرے پاس تھیں وہ پہلے بھیج چکا ہوں۔",
          "",
          "کیا آپ اسٹور اونر سے بات کرنا چاہتے ہیں؟",
          "",
          "YES لکھیں — میں آپ کی تفصیلات اونر کو بھیج دوں گا۔ وہ جلد رابطہ کریں گے۔",
        ),
      });

    case "escalated_owner":
      return pick(language, {
        en: joinLines(
          "I have shared your details with the store owner.",
          "",
          "They will contact you soon.",
        ),
        roman_ur: joinLines(
          "Main ne aap ki details store owner ko bhej di hain.",
          "",
          "Woh jald aap se rabta karenge.",
        ),
        ur: joinLines(
          "میں نے آپ کی تفصیلات اسٹور اونر کو بھیج دی ہیں۔",
          "",
          "وہ جلد آپ سے رابطہ کریں گے۔",
        ),
      });

    case "owner_declined":
      return pick(language, {
        en: joinLines(
          "No problem.",
          "",
          "I can help with a new order anytime — just tell me the product name.",
        ),
        roman_ur: joinLines(
          "Theek hai, koi baat nahi.",
          "",
          "Naye order ke liye product ka naam bhej dein.",
        ),
        ur: joinLines(
          "ٹھیک ہے، کوئی بات نہیں۔",
          "",
          "نئے آرڈر کے لیے پروڈکٹ کا نام بھیج دیں۔",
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

    case "product_photo":
      return pick(language, {
        en: joinLines(`Here is the photo for ${brief.productName}.`),
        roman_ur: joinLines(`${brief.productName} ki photo yeh rahi.`),
        ur: joinLines(`${brief.productName} کی تصویر یہ رہی۔`),
      });

    case "product_photo_missing":
      return pick(language, {
        en: joinLines(
          `Sorry, a photo for ${brief.productName} is not available right now.`,
          "",
          "You can still order by telling me the quantity you want.",
        ),
        roman_ur: joinLines(
          `Maaf kijiye, ${brief.productName} ki photo abhi available nahi hai.`,
          "",
          "Phir bhi quantity bata kar order kar sakte hain.",
        ),
        ur: joinLines(
          `معذرت، ${brief.productName} کی تصویر ابھی دستیاب نہیں۔`,
          "",
          "پھر بھی تعداد بتا کر آرڈر کر سکتے ہیں۔",
        ),
      });

    case "ask_product_photo": {
      const list = brief.matches?.length
        ? brief.matches.map((name) => `• ${name}`).join("\n")
        : null;
      return pick(language, {
        en: joinLines(
          "Which product's photo should I send?",
          list ? "" : null,
          list,
          "",
          "Reply with the product name.",
        ),
        roman_ur: joinLines(
          "Kis product ki photo bhejun?",
          list ? "" : null,
          list,
          "",
          "Product ka naam likh dein.",
        ),
        ur: joinLines(
          "کس پروڈکٹ کی تصویر بھیجوں؟",
          list ? "" : null,
          list,
          "",
          "پروڈکٹ کا نام لکھ دیں۔",
        ),
      });
    }

    case "error":
      return brief.message;

    default: {
      const _exhaustive: never = brief;
      return String(_exhaustive);
    }
  }
}

function statusLabel(
  order: OrderStatusFact,
  language: CustomerLanguage,
): string {
  const key = order.status;
  if (key === "pending" && order.packed) {
    return pick(language, {
      en: "Packed and ready to book with the courier",
      roman_ur: "Pack ho chuka hai, courier booking hone wali hai",
      ur: "پیک ہو چکا ہے، کورئیر بکنگ ہونے والی ہے",
    });
  }
  const labels: Record<string, { en: string; roman_ur: string; ur: string }> = {
    pending: {
      en: "Received — we are preparing it",
      roman_ur: "Order mil gaya — tayari ho rahi hai",
      ur: "آرڈر مل گیا — تیاری ہو رہی ہے",
    },
    booked: {
      en: "Booked with the courier",
      roman_ur: "Courier ke saath book ho gaya",
      ur: "کورئیر کے ساتھ بک ہو گیا",
    },
    picked_up: {
      en: "Picked up by the courier",
      roman_ur: "Courier ne uthaya hai",
      ur: "کورئیر نے اٹھا لیا ہے",
    },
    in_transit: {
      en: "On the way to your city",
      roman_ur: "Aap ke city ki taraf ja raha hai",
      ur: "آپ کے شہر کی طرف جا رہا ہے",
    },
    out_for_delivery: {
      en: "Out for delivery today",
      roman_ur: "Aaj delivery ke liye nikal chuka hai",
      ur: "آج ڈیلیوری کے لیے نکل چکا ہے",
    },
    delivered: {
      en: "Delivered",
      roman_ur: "Deliver ho chuka hai",
      ur: "ڈیلیور ہو چکا ہے",
    },
    attempt_failed: {
      en: "Delivery attempt failed — the courier will try again",
      roman_ur: "Delivery attempt fail hua — courier dobara try karega",
      ur: "ڈیلیوری کوشش ناکام ہوئی — کورئیر دوبارہ کوشش کرے گا",
    },
    returned: {
      en: "Returned to the store",
      roman_ur: "Store wapas aa gaya",
      ur: "اسٹور واپس آ گیا",
    },
    cancelled: {
      en: "Cancelled",
      roman_ur: "Cancel ho chuka hai",
      ur: "منسوخ ہو چکا ہے",
    },
  };
  const row = labels[key] ?? {
    en: key.replace(/_/g, " "),
    roman_ur: key.replace(/_/g, " "),
    ur: key.replace(/_/g, " "),
  };
  return pick(language, row);
}

function renderOrderStatus(order: OrderStatusFact, language: CustomerLanguage): string {
  const status = statusLabel(order, language);
  const items = order.lines
    .map((l) => `• ${productLabel(l.name, l.variant)} × ${l.qty}`)
    .join("\n");
  const tracking = order.trackingNo?.trim() || null;
  const city = order.city?.trim() || null;

  return pick(language, {
    en: joinLines(
      `Here is the latest update for order #${order.number}:`,
      "",
      `Status: ${status}`,
      tracking ? `Tracking: ${tracking}` : null,
      city ? `City: ${city}` : null,
      items ? "" : null,
      items || null,
      "",
      "Need anything else?",
    ),
    roman_ur: joinLines(
      `Order #${order.number} ka latest update:`,
      "",
      `Status: ${status}`,
      tracking ? `Tracking: ${tracking}` : null,
      city ? `City: ${city}` : null,
      items ? "" : null,
      items || null,
      "",
      "Kuch aur madad chahiye?",
    ),
    ur: joinLines(
      `آرڈر #${order.number} کی تازہ ترین معلومات:`,
      "",
      `سٹیٹس: ${status}`,
      tracking ? `ٹریکنگ: ${tracking}` : null,
      city ? `شہر: ${city}` : null,
      items ? "" : null,
      items || null,
      "",
      "کچھ اور مدد چاہیے؟",
    ),
  });
}

/** WhatsApp note to the store owner when a shopper asks to be contacted. */
export function buildCustomerOwnerEscalationMessage(input: {
  storeName: string;
  customerPhone: string;
  customerName?: string | null;
  order?: OrderStatusFact | null;
  customerMessage?: string | null;
}): string {
  const parts = [
    `Customer wants to speak with you (${input.storeName}).`,
    "",
    `Customer: ${input.customerName?.trim() || "Customer"} · ${input.customerPhone}`,
  ];
  if (input.order) {
    parts.push(
      `Order #${input.order.number} · status: ${input.order.status}${
        input.order.trackingNo ? ` · tracking ${input.order.trackingNo}` : ""
      }`,
    );
  }
  if (input.customerMessage?.trim()) {
    parts.push("", `Customer message: ${input.customerMessage.trim().slice(0, 500)}`);
  }
  parts.push("", "Please contact them when you can.");
  return parts.join("\n");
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
