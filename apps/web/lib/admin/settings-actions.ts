"use server";

import { prisma } from "@crackastore/db";
import { updateTag } from "next/cache";
import { parseRupees } from "../catalog/product-input";
import { getAdminContext } from "../data/tenant";
import { normalisePkMobile } from "../phone";
import { tags } from "../storefront/data";

export interface StoreSettingsState {
  ok?: boolean;
  errors?: Partial<Record<"name" | "brand" | "whatsapp" | "currency" | "minOrder" | "codLimit" | "deliveryFee" | "freeDeliveryOver" | "form", string>>;
}

export async function saveStoreSettings(_prev: StoreSettingsState, form: FormData): Promise<StoreSettingsState> {
  const { tenant } = await getAdminContext();
  const get = (k: string) => String(form.get(k) ?? "").trim();
  const errors: NonNullable<StoreSettingsState["errors"]> = {};

  const name = get("name");
  if (name.length < 2 || name.length > 60) errors.name = "Store name: 2–60 characters.";
  const brand = get("brand");
  if (brand.length < 1 || brand.length > 24) errors.brand = "Wordmark: 1–24 characters.";

  const whatsappRaw = get("whatsapp");
  const whatsapp = whatsappRaw ? normalisePkMobile(whatsappRaw) : null;
  if (whatsappRaw && !whatsapp) errors.whatsapp = "Use a Pakistani mobile number like 300 1234567.";

  const language = get("language") === "ur" ? "ur" : "en";
  const currency = get("currency") || "PKR";
  if (currency !== "PKR") errors.currency = "PKR only for now; Gulf currencies come with the Middle East launch.";

  const money = (k: "minOrder" | "codLimit" | "deliveryFee" | "freeDeliveryOver", { required = false, min = 0 } = {}) => {
    const v = parseRupees(get(k));
    if (v === null) {
      if (required) errors[k] = "Required.";
      return 0;
    }
    if (Number.isNaN(v) || v < min) {
      errors[k] = "Enter an amount in rupees.";
      return 0;
    }
    return v;
  };
  const minOrder = money("minOrder");
  const codLimit = money("codLimit", { required: true, min: 100_000 });
  const deliveryFee = money("deliveryFee");
  const freeDeliveryOver = money("freeDeliveryOver");
  if (!errors.codLimit && codLimit < 100_000) errors.codLimit = "Set at least Rs 1,000.";
  if (!errors.minOrder && !errors.codLimit && minOrder > codLimit) errors.minOrder = "Minimum order can’t be above the COD limit.";

  if (Object.keys(errors).length) return { errors };

  await prisma().tenant.update({
    where: { id: tenant.id },
    data: {
      name, brand, whatsapp, currency, language, minOrder, codLimit, deliveryFee, freeDeliveryOver,
      notifyNewOrder: form.get("notifyNewOrder") === "on",
      notifyDailySummary: form.get("notifyDailySummary") === "on",
    },
  });
  updateTag(tags.store(tenant.id));
  return { ok: true };
}
