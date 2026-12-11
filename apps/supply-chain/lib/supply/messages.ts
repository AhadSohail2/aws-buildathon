/**
 * Every WhatsApp text this app sends, in the supplier's language.
 * Counter-offers only ask for a better rate: nothing here accepts a price
 * or agrees to an order on the owner's behalf.
 */
import type { SupplierLanguage } from "@crackastore/db";
import { formatRs } from "./money";

type Lang = SupplierLanguage;

const PKR_URDU = (paisa: number) => formatRs(paisa).replace("Rs ", "") + " روپے";

function productLabel(name: string, variant: string) {
  return variant ? `${name}, ${variant}` : name;
}

export function quoteRequest(p: {
  lang: Lang;
  supplierName: string;
  storeName: string;
  quantity: number;
  product: string;
  variant: string;
  city: string;
}): string {
  const item = productLabel(p.product, p.variant);
  switch (p.lang) {
    case "urdu":
      return `السلام علیکم ${p.supplierName} بھائی، ${p.storeName} کو ${p.quantity} پیس ${item} چاہئیں، ${p.city} ڈیلیوری۔ اپنا بہترین ریٹ، ڈیلیوری کا وقت اور ڈیلیوری چارجز بتا دیں۔ شکریہ۔`;
    case "english":
      return `Hello ${p.supplierName}, ${p.storeName} needs ${p.quantity} pcs of ${item}, delivery to ${p.city}. Please share your best rate, delivery time and delivery charges. Thank you.`;
    default:
      return `Assalam o Alaikum ${p.supplierName} bhai, ${p.storeName} ko ${p.quantity} pcs ${item} chahiye, ${p.city} delivery. Apna best rate, delivery time aur delivery charges bata dein. Shukriya.`;
  }
}

/** One polite counter-offer. Asks for a better rate; never accepts. */
export function counterOffer(p: { lang: Lang; supplierName: string; price: number }): string {
  switch (p.lang) {
    case "urdu":
      return `شکریہ ${p.supplierName} بھائی۔ کیا آپ ${PKR_URDU(p.price)} فی پیس تک کر سکتے ہیں؟ اپنا بہتر ریٹ بتا دیں۔`;
    case "english":
      return `Thank you ${p.supplierName}. Could you do ${formatRs(p.price)} per piece? Please let us know your best rate.`;
    default:
      return `Shukriya ${p.supplierName} bhai. Kya aap ${formatRs(p.price)} per piece tak kar sakte hain? Apna behtar rate bata dein.`;
  }
}

/** Clarifying questions, keyed by what is missing. */
export function clarifyingQuestion(lang: Lang, missing: "price" | "delivery" | "later", deadline?: string): string {
  const by = deadline ? ` ${deadline}` : "";
  const q = {
    urdu: {
      price: "معذرت، آپ کا فی پیس ریٹ واضح نہیں ہوا۔ فی پیس ریٹ، ڈیلیوری کا وقت اور ڈیلیوری چارجز بتا دیں۔",
      delivery: "شکریہ! ڈیلیوری میں کتنے دن لگیں گے اور ڈیلیوری چارجز کتنے ہوں گے؟",
      later: `ٹھیک ہے، مہربانی کر کے${by} تک ریٹ بتا دیں۔`,
    },
    english: {
      price: "Sorry, we couldn't read your per-piece rate. Please share the rate per piece, delivery time and delivery charges.",
      delivery: "Thank you! How many days for delivery, and what are the delivery charges?",
      later: `No problem, please share your rate${by ? ` by${by}` : " soon"}.`,
    },
    roman_urdu: {
      price: "Maazrat, aap ka per piece rate samajh nahi aaya. Per piece rate, delivery time aur delivery charges bata dein.",
      delivery: "Shukriya! Delivery mein kitne din lagenge aur delivery charges kitne honge?",
      later: `Theek hai, meharbani karke${by ? by + " tak" : " jaldi"} rate bata dein.`,
    },
  } as const;
  return q[lang][missing];
}

export function orderMessage(p: {
  lang: Lang;
  supplierName: string;
  storeName: string;
  poNumber: number;
  quantity: number;
  product: string;
  variant: string;
  unitPrice: number;
  total: number;
  address: string;
  city: string;
  neededBy: string;
}): string {
  const item = productLabel(p.product, p.variant);
  const where = [p.address, p.city].filter(Boolean).join(", ");
  switch (p.lang) {
    case "urdu":
      return `السلام علیکم ${p.supplierName} بھائی، ${p.storeName} کا آرڈر PO-${p.poNumber}: ${p.quantity} پیس ${item}، ${PKR_URDU(p.unitPrice)} فی پیس، کل ${PKR_URDU(p.total)}۔ ڈیلیوری: ${where}، ${p.neededBy} تک۔ تصدیق کے لیے "confirm" لکھ کر بھیجیں۔`;
    case "english":
      return `Hello ${p.supplierName}, order PO-${p.poNumber} from ${p.storeName}: ${p.quantity} pcs of ${item} at ${formatRs(p.unitPrice)} per piece, total ${formatRs(p.total)}. Deliver to ${where} by ${p.neededBy}. Please reply "confirm" to confirm.`;
    default:
      return `Assalam o Alaikum ${p.supplierName} bhai, ${p.storeName} ka order PO-${p.poNumber}: ${p.quantity} pcs ${item}, ${formatRs(p.unitPrice)} per piece, total ${formatRs(p.total)}. Delivery: ${where}, ${p.neededBy} tak. Confirm karne ke liye "confirm" likh kar bhej dein.`;
  }
}

/** To the store owner (Roman Urdu friendly, with Approve/Reject buttons). */
export function ownerApprovalPrompt(summary: string): string {
  return `${summary}\nApprove karein?`;
}

export function approvalButtons(approvalId: string) {
  return [
    { id: `approve:${approvalId}`, title: "Approve" },
    { id: `reject:${approvalId}`, title: "Reject" },
  ];
}
