import { Card, CardDescription, CardTitle, NavTabs, PageHeader } from "@crackastore/ui";
import { withTenant } from "@crackastore/db";
import type { Metadata } from "next";
import { getAdminContext } from "@/lib/data/tenant";
import { SETTINGS_TABS } from "../tabs";
import { PayoutForm } from "../payments/payout-form";
import { StoreSettingsForm } from "./store-settings-form";

export const metadata: Metadata = { title: "Store settings" };

const mask = (iban: string) => `${iban.slice(0, 4)} •••• •••• •••• •••• ${iban.slice(-4)}`;

export default async function StoreSettingsPage() {
  const { tenant, role } = await getAdminContext();
  const payout = await withTenant(tenant.id, (tx) => tx.paymentSettings.findFirst());
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Settings" title="Your store" />
      <NavTabs label="Settings sections" tabs={SETTINGS_TABS} current="/admin/settings/store" />
      <StoreSettingsForm
        values={{
          name: tenant.name,
          brand: tenant.brand,
          host: tenant.host,
          ...tenant.settings,
          deliveryFee: tenant.delivery.fee,
          freeDeliveryOver: tenant.delivery.freeOver,
        }}
      />
      <Card className="flex flex-col gap-5">
        <div>
          <CardTitle>Bank account for COD</CardTitle>
          <CardDescription>Shown on checkout so customers can transfer before the parcel goes out, or pay the rider in cash.</CardDescription>
        </div>
        <PayoutForm
          canEdit={role === "owner"}
          values={{ bankName: payout?.bankName ?? "", accountTitle: payout?.accountTitle ?? "", ibanMasked: payout?.iban ? mask(payout.iban) : null }}
        />
      </Card>
    </div>
  );
}
