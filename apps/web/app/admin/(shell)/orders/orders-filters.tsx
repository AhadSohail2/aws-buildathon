"use client";

import { COURIERS, CourierBadge, FilterTabs, Select, buttonClassName, cx, type CourierId } from "@crackastore/ui";
import { Tags } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { LabelManager } from "@/components/admin/label-manager";
import { LABEL_SWATCH } from "@/components/admin/order-label";
import { SearchBox } from "@/components/admin/search-box";
import type { OrderLabelSummary } from "@/lib/data/types";
import { hasFilters, ordersHref, type OrdersQuery } from "@/lib/orders/query";
import { DATE_RANGES, ORDER_VIEWS, type DateRange, type OrderView } from "@/lib/orders/status";

const COURIER_IDS = Object.keys(COURIERS) as CourierId[];

/** Tabs, search and filters for the orders list. Everything lives in the URL. */
export function OrdersFilters({
  query,
  counts,
  labels,
}: {
  query: OrdersQuery;
  counts: Record<OrderView, number>;
  labels: OrderLabelSummary[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [managing, setManaging] = useState(false);

  const go = (patch: Partial<OrdersQuery>) => startTransition(() => router.replace(ordersHref(query, patch), { scroll: false }));

  return (
    <div className={cx("flex flex-col gap-4 transition-opacity", pending && "opacity-70")} aria-busy={pending || undefined}>
      <FilterTabs
        label="Order status"
        tabs={ORDER_VIEWS.map((v) => ({
          href: ordersHref(query, { view: v.id }),
          label: v.label,
          count: counts[v.id],
          active: (query.view ?? "all") === v.id,
        }))}
      />

      <div className="flex flex-wrap items-center gap-3">
        <SearchBox
          label="Search orders"
          placeholder="Order #, name, phone, city or tracking no."
          value={query.q ?? ""}
          onSearch={(q) => go({ q })}
        />
        <Select
          label="Courier"
          hideLabel
          className="w-44"
          value={query.courier ?? ""}
          onValueChange={(v) => go({ courier: (v || undefined) as CourierId | undefined })}
          options={[
            { value: "", label: "All couriers" },
            ...COURIER_IDS.map((id) => ({ value: id, label: COURIERS[id].name, icon: <CourierBadge courier={id} size="sm" /> })),
          ]}
        />
        <Select
          label="Label"
          hideLabel
          className="w-48"
          value={query.labelId ?? ""}
          onValueChange={(v) => go({ labelId: v || undefined })}
          options={[
            { value: "", label: "All labels" },
            ...labels.map((l) => ({ value: l.id, label: l.name, hint: l.count, icon: <span className={cx("block size-2.5 rounded-full", LABEL_SWATCH[l.color])} /> })),
          ]}
        />
        <Select
          label="Placed"
          hideLabel
          className="w-40"
          value={query.range ?? "all"}
          onValueChange={(v) => go({ range: v as DateRange })}
          options={DATE_RANGES.map((r) => ({ value: r.id, label: r.label }))}
        />
        <button type="button" onClick={() => setManaging(true)} className={buttonClassName({ variant: "secondary" })}>
          <Tags aria-hidden />
          Labels
        </button>
        {hasFilters(query) ? (
          <Link
            href={ordersHref({ view: query.view })}
            scroll={false}
            className="inline-flex h-11 items-center px-2 text-sm font-medium text-mute underline-offset-4 hover:text-ink hover:underline"
          >
            Clear filters
          </Link>
        ) : null}
      </div>

      <LabelManager open={managing} labels={labels} onClose={() => setManaging(false)} />
    </div>
  );
}
