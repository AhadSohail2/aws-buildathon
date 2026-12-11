import { ButtonLink, Card, CardDescription, CardTitle, Money, NavTabs, PageHeader, Pill } from "@crackastore/ui";
import { withTenant } from "@crackastore/db";
import type { Metadata } from "next";
import Link from "next/link";
import { getAdminContext } from "@/lib/data/tenant";
import { SETTINGS_TABS } from "../tabs";
import { PayoutForm } from "./payout-form";

export const metadata: Metadata = { title: "Payments" };

const mask = (iban: string) => `${iban.slice(0, 4)} •••• •••• •••• •••• ${iban.slice(-4)}`;

export default async function PaymentsSettingsPage() {
  const { tenant, role } = await getAdminContext();
  const payout = await withTenant(tenant.id, (tx) => tx.paymentSettings.findFirst());
  const s = tenant.settings;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Settings · Payments" title="Getting paid" />
      <NavTabs label="Settings sections" tabs={SETTINGS_TABS} current="/admin/settings/payments" />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <Card className="flex flex-col gap-5">
          <div>
            <CardTitle>Payout bank account</CardTitle>
            <CardDescription>Couriers send your COD here every week. Give the same account to each courier when you connect them.</CardDescription>
          </div>
          <PayoutForm
            canEdit={role === "owner"}
            values={{ bankName: payout?.bankName ?? "", accountTitle: payout?.accountTitle ?? "", ibanMasked: payout?.iban ? mask(payout.iban) : null }}
          />
        </Card>

        <div className="flex flex-col gap-5">
          <Card className="flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <CardTitle>Cash on delivery</CardTitle>
                <CardDescription>The only payment method today. Customers pay the rider.</CardDescription>
              </div>
              <Pill tone="green">On</Pill>
            </div>
            <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2.5 text-sm">
              <dt className="text-mute">Largest COD order</dt>
              <dd><Money amount={s.codLimit} /></dd>
              <dt className="text-mute">Minimum order</dt>
              <dd>{s.minOrder ? <Money amount={s.minOrder} /> : "None"}</dd>
              <dt className="text-mute">Delivery fee</dt>
              <dd><Money amount={tenant.delivery.fee} /></dd>
              <dt className="text-mute">Free delivery over</dt>
              <dd><Money amount={tenant.delivery.freeOver} /></dd>
            </dl>
            <ButtonLink href="/admin/settings/store" variant="secondary" size="sm" className="self-start">
              Change in Store settings
            </ButtonLink>
          </Card>
          <Card padding="md" className="text-sm">
            <p className="font-semibold">Card and wallet payments</p>
            <p className="mt-1 text-mute">
              JazzCash, Easypaisa and cards are coming. Until then, track what couriers owe you in the{" "}
              <Link href="/admin/cod" className="text-blue hover:underline">
                COD ledger
              </Link>
              .
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}
