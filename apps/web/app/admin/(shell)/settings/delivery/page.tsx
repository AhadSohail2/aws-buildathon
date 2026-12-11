import { Card, CardDescription, CardTitle, NavTabs, PageHeader, Pill } from "@crackastore/ui";
import { Lock } from "lucide-react";
import type { Metadata } from "next";
import { adminRepository } from "@/lib/data/tenant";
import { minutesAgo } from "@/lib/format";
import { CityMappingList } from "./city-mapping";
import { CourierCard } from "./courier-card";
import { DomainPanel } from "./domain-panel";
import { SETTINGS_TABS } from "../tabs";

export const metadata: Metadata = { title: "Couriers and domain" };

export default async function DeliverySettingsPage() {
  const repo = await adminRepository();
  const now = repo.now();
  const [accounts, mappings, cities, domains] = await Promise.all([
    repo.listCourierAccounts(),
    repo.listCityMappings(),
    repo.listCourierCities(),
    repo.listDomains(),
  ]);
  const unmatched = mappings.filter((m) => !m.mappedTo).length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Settings · Delivery" title="Couriers and your domain" />
      <NavTabs label="Settings sections" tabs={SETTINGS_TABS} current="/admin/settings/delivery" />

      <section aria-label="Courier accounts" className="grid gap-5 md:grid-cols-2 2xl:grid-cols-4">
        {accounts.map((a) => (
          <CourierCard key={a.courier} account={a} syncedLabel={a.lastSyncedAt ? `Last synced ${minutesAgo(a.lastSyncedAt, now)}` : "Not connected"} />
        ))}
      </section>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_29rem]">
        <Card className="flex flex-col">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle>City names couriers understand</CardTitle>
              <CardDescription>We match what customers type to each courier’s city list.</CardDescription>
            </div>
            {unmatched > 0 ? <Pill tone="red">{unmatched} needs a fix</Pill> : <Pill tone="green">All matched</Pill>}
          </div>
          <CityMappingList mappings={mappings} cities={cities} />
          <p className="mt-6 rounded-row bg-gold-wash px-4 py-3 text-sm">
            Orders with an unmatched city wait in Dispatch until you pick one.
          </p>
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
    </div>
  );
}
