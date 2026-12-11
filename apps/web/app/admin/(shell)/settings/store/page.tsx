import { NavTabs, PageHeader } from "@crackastore/ui";
import type { Metadata } from "next";
import { getAdminContext } from "@/lib/data/tenant";
import { SETTINGS_TABS } from "../tabs";
import { StoreSettingsForm } from "./store-settings-form";

export const metadata: Metadata = { title: "Store settings" };

export default async function StoreSettingsPage() {
  const { tenant } = await getAdminContext();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Settings · Store" title="Your store" />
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
    </div>
  );
}
