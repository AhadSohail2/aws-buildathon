"use client";

import {
  DataCell,
  DataHeader,
  DataRow,
  DataRowGroup,
  DataTable,
  Money,
  Pill,
  RowMenu,
  Select,
  col,
  columns,
  cx,
  type MenuEntry,
} from "@crackastore/ui";
import { Ban, CircleCheck, ExternalLink, MessageCircle, Phone, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { PromptDialog } from "@/components/admin/prompt-dialog";
import { SearchBox } from "@/components/admin/search-box";
import { setCustomerBlocked } from "@/lib/admin/customer-actions";
import { CUSTOMER_SORTS, RISK_META, customerKey, customersHref, type CustomersQuery } from "@/lib/customers/query";
import type { CustomerSort, CustomerSummary } from "@/lib/data/types";

export interface CustomerRow extends CustomerSummary {
  lastOrderLabel: string;
}

const cols = columns(
  col.fill(1.4),
  col.fixed(168),
  col.fixed(80),
  col.fixed(240),
  col.fixed(120),
  col.fixed(148),
  col.fixed(40),
);

/** Search and sort; the status tabs are links rendered by the page. */
export function CustomersFilters({ query }: { query: CustomersQuery }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const go = (patch: Partial<CustomersQuery>) => startTransition(() => router.replace(customersHref(query, patch), { scroll: false }));
  return (
    <div className={cx("flex flex-wrap items-center gap-3 transition-opacity", pending && "opacity-70")}>
      <SearchBox label="Search customers" placeholder="Name, phone or city" value={query.q ?? ""} onSearch={(q) => go({ q })} />
      <Select<CustomerSort>
        label="Sort"
        hideLabel
        className="w-48"
        value={query.sort}
        onValueChange={(sort) => go({ sort })}
        options={CUSTOMER_SORTS.map((s) => ({ value: s.id, label: s.label }))}
      />
    </div>
  );
}

export function CustomersTable({ rows }: { rows: CustomerRow[] }) {
  const router = useRouter();
  const [blockFor, setBlockFor] = useState<CustomerRow | null>(null);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [pending, startTransition] = useTransition();

  const block = (c: CustomerRow, blocked: boolean, reason?: string) =>
    startTransition(async () => {
      const r = await setCustomerBlocked(c.phone, blocked, reason);
      setMessage(r.ok ? { text: r.message } : { text: r.error, error: true });
      setBlockFor(null);
      router.refresh();
    });

  const entries = (c: CustomerRow): MenuEntry[] => [
    { id: "view", label: "View customer", icon: <ExternalLink />, href: `/admin/customers/${customerKey(c.phone)}` },
    { id: "orders", label: "View their orders", icon: <ShoppingBag />, href: `/admin/orders?q=${encodeURIComponent(c.phone)}` },
    { id: "wa", label: "Message on WhatsApp", icon: <MessageCircle />, href: `https://wa.me/${customerKey(c.phone)}`, newTab: true },
    { id: "call", label: "Call", icon: <Phone />, href: `tel:${c.phone.replace(/\s/g, "")}` },
    { kind: "separator", id: "s" },
    c.blocked
      ? { id: "unblock", label: "Unblock", icon: <CircleCheck />, onSelect: () => block(c, false) }
      : { id: "block", label: "Block from ordering…", icon: <Ban />, danger: true, onSelect: () => setBlockFor(c) },
  ];

  return (
    <>
      {message ? (
        <p aria-live="polite" className={cx("mb-2 text-sm", message.error ? "text-red" : "text-mute")}>
          {pending ? "Working…" : message.text}
        </p>
      ) : null}
      <div className="overflow-x-auto">
        <DataTable label="Customers" columns={cols} className="min-w-240">
          <DataHeader>
            <DataCell header>Customer</DataCell>
            <DataCell header>Phone</DataCell>
            <DataCell header align="end">Orders</DataCell>
            <DataCell header>Delivered · returned</DataCell>
            <DataCell header align="end">Spent</DataCell>
            <DataCell header>Risk</DataCell>
            <DataCell header>
              <span className="sr-only">Actions</span>
            </DataCell>
          </DataHeader>
          <DataRowGroup>
            {rows.map((c) => {
              const href = `/admin/customers/${customerKey(c.phone)}`;
              return (
                <DataRow key={c.phone} divided>
                  <DataCell>
                    <Link href={href} className="block truncate font-semibold hover:underline">
                      {c.name}
                    </Link>
                    <p className="mt-1 truncate text-xs text-mute">
                      {c.city} · last{" "}
                      <Link href={`/admin/orders/${c.lastOrderNumber}`} className="hover:underline">
                        #{c.lastOrderNumber}
                      </Link>{" "}
                      {c.lastOrderLabel}
                    </p>
                  </DataCell>
                  <DataCell mono muted className="text-xs">
                    <Link href={href} className="hover:text-ink hover:underline">
                      {c.phone}
                    </Link>
                  </DataCell>
                  <DataCell align="end" mono>
                    <Link href={`/admin/orders?q=${encodeURIComponent(c.phone)}`} className="hover:underline">
                      {c.orders}
                    </Link>
                  </DataCell>
                  <DataCell className="whitespace-nowrap text-sm">
                    {c.delivered} delivered · {c.returned + c.failed} returned/refused
                  </DataCell>
                  <DataCell align="end">
                    <Money amount={c.spent} />
                  </DataCell>
                  <DataCell>
                    {c.blocked ? <Pill tone="ink">Blocked</Pill> : <Pill tone={RISK_META[c.risk].tone}>{RISK_META[c.risk].label}</Pill>}
                  </DataCell>
                  <DataCell>
                    <RowMenu label={c.name} entries={entries(c)} disabled={pending} />
                  </DataCell>
                </DataRow>
              );
            })}
          </DataRowGroup>
        </DataTable>
      </div>
      <PromptDialog
        key={blockFor?.phone ?? "none"}
        open={blockFor !== null}
        title={`Block ${blockFor?.name ?? "customer"}?`}
        description="They won’t be able to place cash on delivery orders with this number. Existing orders aren’t touched."
        label="Reason (only your team sees it)"
        confirmLabel="Block"
        allowEmpty
        suggestions={["Fake orders", "Refused at the door repeatedly", "Abusive to riders"]}
        pending={pending}
        onSubmit={(reason) => blockFor && block(blockFor, true, reason)}
        onClose={() => setBlockFor(null)}
      />
    </>
  );
}
