import { Card, CardDescription, CardTitle, PageHeader } from "@crackastore/ui";
import { withTenant } from "@crackastore/db";
import { Lock } from "lucide-react";
import type { Metadata } from "next";
import { adminRepository, getAdminContext } from "@/lib/data/tenant";
import { minutesAgo } from "@/lib/format";
import { PayoutForm } from "../payments/payout-form";
import { DomainPanel } from "./domain-panel";
import { StoreSettingsForm } from "./store-settings-form";

export const metadata: Metadata = { title: "Store settings" };

const mask = (iban: string) => `${iban.slice(0, 4)} •••• •••• •••• •••• ${iban.slice(-4)}`;

export default async function StoreSettingsPage() {
  const { tenant, role } = await getAdminContext();
  const repo = await adminRepository();
  const now = repo.now();
  const [payout, domains] = await Promise.all([
    withTenant(tenant.id, (tx) => tx.paymentSettings.findFirst()),
    repo.listDomains(),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Settings" title="Your store" />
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
      <Card className="flex flex-col">
        <CardTitle>Your domain</CardTitle>
        <DomainPanel domains={domains.map((d) => ({ ...d, checkedLabel: d.checkedAt ? `Checked ${minutesAgo(d.checkedAt, now)}` : undefined }))} />
        <p className="mt-6 flex items-center gap-2 rounded-row bg-green-soft px-4 py-3 text-sm text-green">
          <Lock aria-hidden className="size-4 stroke-[1.75]" />
          Free SSL certificate is issued automatically once DNS is ready.
        </p>
      </Card>
    </div>
  );
}
