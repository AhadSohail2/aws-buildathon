"use client";

import { Button, Card, CardDescription, CardTitle, Field, Pill, SelectField, Toggle, formatMoney } from "@crackastore/ui";
import { Check } from "lucide-react";
import { useActionState, useState } from "react";
import { saveStoreSettings, type StoreSettingsState } from "@/lib/admin/settings-actions";
import type { StoreSettings } from "@/lib/data/types";

/** Not in Figma yet: built from the shared components. */

const rs = (paisa: number) => (paisa ? String(paisa / 100) : "");

export function StoreSettingsForm({
  values,
}: {
  values: StoreSettings & { name: string; brand: string; host: string; deliveryFee: number; freeDeliveryOver: number };
}) {
  const [state, action, pending] = useActionState<StoreSettingsState, FormData>(saveStoreSettings, {});
  const e = state.errors ?? {};
  const [notifyNewOrder, setNotifyNewOrder] = useState(values.notifyNewOrder);
  const [notifyDaily, setNotifyDaily] = useState(values.notifyDailySummary);
  const [fee, setFee] = useState(rs(values.deliveryFee));
  const [freeOver, setFreeOver] = useState(rs(values.freeDeliveryOver));

  const feeNum = Math.round(Number(fee.replace(/,/g, "")) * 100) || 0;
  const freeNum = Math.round(Number(freeOver.replace(/,/g, "")) * 100) || 0;

  return (
    <form action={action} className="flex flex-col gap-5">
      {notifyNewOrder ? <input type="hidden" name="notifyNewOrder" value="on" /> : null}
      {notifyDaily ? <input type="hidden" name="notifyDailySummary" value="on" /> : null}

      <div className="grid gap-5 xl:grid-cols-2">
        <Card className="flex flex-col gap-4">
          <div>
            <CardTitle>Profile</CardTitle>
            <CardDescription>
              How your store appears to customers at <span className="font-mono">{values.host}</span>.
            </CardDescription>
          </div>
          <Field label="Store name" name="name" defaultValue={values.name} error={e.name} required />
          <Field label="Wordmark" name="brand" defaultValue={values.brand} error={e.brand} hint="The short name in your store header, e.g. Noor." required />
          <Field
            label="WhatsApp number"
            name="whatsapp"
            type="tel"
            prefix="+92"
            defaultValue={values.whatsapp?.replace(/^\+92\s?/, "") ?? ""}
            error={e.whatsapp}
            hint="Customers tap this for order questions."
          />
          <SelectField
            label="Store language"
            name="language"
            defaultValue={values.language}
            options={[
              { value: "en", label: "English" },
              { value: "ur", label: "اردو (Urdu, right-to-left)" },
            ]}
            hint="What customers see on your store. Product names stay as you write them."
          />
          <SelectField
            label="Currency"
            name="currency"
            defaultValue={values.currency}
            error={e.currency}
            options={[{ value: "PKR", label: "Pakistani rupee (Rs)" }]}
            hint="AED and SAR arrive with the Middle East launch."
          />
        </Card>

        <Card className="flex flex-col gap-4">
          <div>
            <CardTitle>Cash on delivery</CardTitle>
            <CardDescription>Limits protect you from big orders that are likely to be refused at the door.</CardDescription>
          </div>
          <Field label="Minimum order" name="minOrder" prefix="Rs" mono inputMode="decimal" defaultValue={rs(values.minOrder)} error={e.minOrder} hint="Leave empty for no minimum." />
          <Field label="Largest COD order" name="codLimit" prefix="Rs" mono inputMode="decimal" defaultValue={rs(values.codLimit)} error={e.codLimit} required />
        </Card>

        <Card className="flex flex-col gap-4">
          <div>
            <CardTitle>Delivery fee</CardTitle>
            <CardDescription>One flat fee, waived above a basket size.</CardDescription>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Flat fee" name="deliveryFee" prefix="Rs" mono inputMode="decimal" value={fee} onChange={(ev) => setFee(ev.target.value)} error={e.deliveryFee} />
            <Field label="Free delivery over" name="freeDeliveryOver" prefix="Rs" mono inputMode="decimal" value={freeOver} onChange={(ev) => setFreeOver(ev.target.value)} error={e.freeDeliveryOver} hint="Leave empty to always charge." />
          </div>
          <p className="rounded-row bg-paper px-4 py-3 text-sm" aria-live="polite">
            Customers pay {feeNum ? formatMoney(feeNum) : "no"} delivery{freeNum ? `, free over ${formatMoney(freeNum)}` : ""}.
          </p>
        </Card>

        <Card className="flex flex-col gap-4">
          <CardTitle>Notifications</CardTitle>
          <Toggle label="Email me when a new order comes in" checked={notifyNewOrder} onCheckedChange={setNotifyNewOrder} />
          <Toggle label="Send a daily summary of orders and COD" checked={notifyDaily} onCheckedChange={setNotifyDaily} />
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save settings"}
        </Button>
        <span aria-live="polite">
          {state.ok ? (
            <Pill tone="green" icon={<Check aria-hidden />}>
              Saved
            </Pill>
          ) : e.form ? (
            <span className="text-sm text-red">{e.form}</span>
          ) : null}
        </span>
      </div>
    </form>
  );
}
