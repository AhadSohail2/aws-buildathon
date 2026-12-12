"use client";

import {
  Checkbox,
  Money,
  Pill,
  RowMenu,
  StatusPill,
  buttonClassName,
  cx,
  type MenuEntry,
  Menu,
} from "@crackastore/ui";
import { ArrowRight, ChevronDown, Copy, Download, ExternalLink, Eye, EyeOff, FolderInput, Pencil, Tag, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { PromptDialog } from "@/components/admin/prompt-dialog";
import { StripeArt } from "@/components/stripe-art";
import { bulkProductAction, bulkProductCollection, bulkProductTag, duplicateProduct, setProductStatus, type CatalogResult } from "@/lib/catalog/admin-actions";
import { stockState } from "@/lib/catalog/query";
import type { ProductArt } from "@/lib/data/types";

export interface ProductRow {
  id: string;
  name: string;
  sku: string;
  status: "active" | "draft";
  variantCount: number;
  stock: number;
  lowStockAt: number;
  price: number;
  compareAtPrice?: number;
  sold30d: number;
  collection: string;
  tags: string[];
  art: ProductArt;
  image?: string;
  storeUrl: string;
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

function toCsv(rows: ProductRow[]) {
  const cell = (v: string | number) => {
    let s = String(v);
    if (/^[=+\-@]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const head = ["Name", "SKU", "Status", "Price (Rs)", "Compare at (Rs)", "Stock", "Low stock at", "Collection", "Tags", "Sold 30 days"];
  const body = rows.map((r) =>
    [r.name, r.sku, r.status, r.price / 100, r.compareAtPrice ? r.compareAtPrice / 100 : "", r.stock, r.lowStockAt, r.collection, r.tags.join("|"), r.sold30d]
      .map(cell)
      .join(","),
  );
  return [head.map(cell).join(","), ...body].join("\r\n");
}

type Prompt = { kind: "collection" } | { kind: "tag"; on: boolean };

export function ProductsTable({ rows, collections, tags }: { rows: ProductRow[]; collections: string[]; tags: string[] }) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string[] | null>(null);
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [promptKey, setPromptKey] = useState(0);
  const [pending, startTransition] = useTransition();

  const chosen = rows.filter((r) => selected.has(r.id));
  const ids = chosen.map((r) => r.id);
  const all = rows.length > 0 && chosen.length === rows.length;

  const done = (r: CatalogResult, clear = true) => {
    setMessage(r.ok ? { text: r.message } : { text: r.error, error: true });
    if (r.ok && clear) setSelected(new Set());
    router.refresh();
  };
  const run = (fn: () => Promise<CatalogResult>, clear = true) => startTransition(async () => done(await fn(), clear));
  const openPrompt = (p: Prompt) => {
    setPromptKey((k) => k + 1);
    setPrompt(p);
  };

  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const drafts = chosen.filter((r) => r.status === "draft").length;
  const live = chosen.length - drafts;
  const bulkEntries: MenuEntry[] = [
    { id: "pub", label: "Publish to store", icon: <Eye />, hint: drafts, disabled: !drafts, onSelect: () => run(() => bulkProductAction(ids, "publish")) },
    { id: "draft", label: "Hide from store (draft)", icon: <EyeOff />, hint: live, disabled: !live, onSelect: () => run(() => bulkProductAction(ids, "draft")) },
    { kind: "separator", id: "s1" },
    { id: "col", label: "Move to collection…", icon: <FolderInput />, onSelect: () => openPrompt({ kind: "collection" }) },
    { id: "tag", label: "Add tag…", icon: <Tag />, onSelect: () => openPrompt({ kind: "tag", on: true }) },
    { id: "untag", label: "Remove tag…", icon: <Tag />, onSelect: () => openPrompt({ kind: "tag", on: false }) },
    { id: "csv", label: "Export to CSV", icon: <Download />, onSelect: () => download(`products-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(chosen)) },
    { kind: "separator", id: "s2" },
    { id: "del", label: "Delete products", icon: <Trash2 />, danger: true, onSelect: () => setConfirmDelete(ids) },
  ];

  const rowEntries = (r: ProductRow): MenuEntry[] => [
    { id: "edit", label: "Edit product", icon: <Pencil />, href: `/admin/products/${r.id}` },
    { id: "view", label: r.status === "active" ? "View on your store" : "Preview on your store", icon: <ExternalLink />, href: r.storeUrl, newTab: true },
    {
      id: "status",
      label: r.status === "active" ? "Hide from store (draft)" : "Publish to store",
      icon: r.status === "active" ? <EyeOff /> : <Eye />,
      onSelect: () => run(() => setProductStatus(r.id, r.status === "active" ? "draft" : "active"), false),
    },
    { id: "dup", label: "Duplicate", icon: <Copy />, onSelect: () => startTransition(() => duplicateProduct(r.id)) },
    { kind: "separator", id: "s" },
    { id: "del", label: "Delete", icon: <Trash2 />, danger: true, onSelect: () => setConfirmDelete([r.id]) },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex min-h-11 flex-wrap items-center gap-3">
        <Checkbox
          aria-label={all ? "Unselect all products" : "Select all products on this page"}
          checked={all}
          indeterminate={chosen.length > 0 && !all}
          onChange={() => setSelected(all ? new Set() : new Set(rows.map((r) => r.id)))}
        />
        {chosen.length ? (
          <>
            <span className="text-sm font-semibold">{plural(chosen.length, "product")} selected</span>
            <Menu
              label={`Actions for ${plural(chosen.length, "product")}`}
              trigger={
                <>
                  Actions
                  <ChevronDown aria-hidden />
                </>
              }
              triggerClassName={buttonClassName({ variant: "primary", size: "sm" })}
              entries={bulkEntries}
              disabled={pending}
              panelClassName="w-72"
            />
            <button type="button" className="text-sm text-mute underline-offset-4 hover:text-ink hover:underline" onClick={() => setSelected(new Set())}>
              Clear selection
            </button>
          </>
        ) : (
          <span className="text-sm text-mute">Select products to publish, organise, export or delete several at once.</span>
        )}
        <p aria-live="polite" className={cx("ms-auto text-sm", message?.error ? "text-red" : "text-mute")}>
          {pending ? "Working…" : message?.text}
        </p>
      </div>

      <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map((r) => {
          const state = stockState(r);
          const sel = selected.has(r.id);
          const low = state !== "ok" && r.status === "active";
          return (
            <li key={r.id}>
              <article
                className={cx(
                  "group/card flex h-full flex-col overflow-hidden rounded-card border bg-card transition",
                  sel ? "border-ink ring-2 ring-ink/10" : low ? "border-red/40 bg-red-wash/40" : "border-line",
                )}
              >
                <div className="relative aspect-[1.13] overflow-hidden bg-gold-wash">
                  <Link href={`/admin/products/${r.id}`} className="absolute inset-0 block" tabIndex={-1} aria-hidden>
                    {r.image ? (
                      // eslint-disable-next-line @next/next/no-img-element -- pre-sized WebP from /media
                      <img
                        src={r.image}
                        alt=""
                        className="size-full object-cover transition duration-300 group-hover/card:scale-[1.03]"
                      />
                    ) : (
                      <StripeArt art={r.art} stripes={6} className="size-full transition duration-300 group-hover/card:scale-[1.03]" />
                    )}
                  </Link>

                  <div className="absolute start-3 top-3 z-10">
                    <Checkbox aria-label={`Select ${r.name}`} checked={sel} onChange={() => toggle(r.id)} />
                  </div>

                  {low ? (
                    <span className="absolute start-3 top-12 z-10">
                      <Pill tone="gold">{state === "out" ? "Out of stock" : "Low stock"}</Pill>
                    </span>
                  ) : null}

                  {r.status === "draft" ? (
                    <span className="absolute start-3 bottom-3 z-10">
                      <StatusPill status="draft" />
                    </span>
                  ) : null}

                  <div className="absolute end-3 top-3 z-10 flex items-center gap-1.5">
                    <Link
                      href={`/admin/products/${r.id}`}
                      aria-label={`Edit ${r.name}`}
                      className="inline-flex size-9 items-center justify-center rounded-full border border-line bg-card text-ink shadow-pop transition hover:bg-sand"
                    >
                      <Pencil aria-hidden className="size-4" />
                    </Link>
                    <div className="rounded-full border border-line bg-card shadow-pop">
                      <RowMenu label={r.name} entries={rowEntries(r)} disabled={pending} />
                    </div>
                  </div>
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <p className="text-xs tracking-label text-mute uppercase">
                    {r.collection || (r.status === "draft" ? "Draft" : "Catalog")}
                  </p>
                  <h2 className="mt-2 text-md font-bold tracking-tight">
                    <Link href={`/admin/products/${r.id}`} className="hover:underline">
                      {r.name}
                    </Link>
                  </h2>

                  <div className="mt-4 flex items-end justify-between gap-3">
                    <div>
                      <Money amount={r.price} className="text-base font-semibold" />
                      {r.compareAtPrice ? (
                        <Money amount={r.compareAtPrice} className="ms-2 text-xs text-mute line-through" />
                      ) : null}
                    </div>
                    <span className={cx("flex items-center gap-1.5 text-sm", low ? "text-gold" : "text-brand")}>
                      <i aria-hidden className="size-1 rounded-full bg-current" />
                      {state === "out" ? "Out of stock" : `${r.stock.toLocaleString("en-US")} in stock`}
                    </span>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-line pt-4">
                    <span className="rounded-input border border-line px-2 py-1 text-xs text-mute">
                      {plural(r.variantCount, "variant")}
                    </span>
                    <span className="rounded-input border border-line px-2 py-1 font-mono text-xs text-mute">{r.sku}</span>
                    {r.sold30d > 0 ? (
                      <span className="rounded-input border border-line px-2 py-1 text-xs text-mute">{r.sold30d} sold · 30d</span>
                    ) : null}
                    <Link
                      href={`/admin/products/${r.id}`}
                      className="ms-auto inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline"
                    >
                      Edit product
                      <ArrowRight aria-hidden className="size-3.5" />
                    </Link>
                  </div>
                </div>
              </article>
            </li>
          );
        })}
      </ul>

      <ConfirmDialog
        open={confirmDelete !== null}
        title={confirmDelete && confirmDelete.length > 1 ? `Delete ${confirmDelete.length} products?` : "Delete this product?"}
        confirmLabel="Delete"
        danger
        pending={pending}
        onConfirm={() =>
          confirmDelete &&
          run(async () => {
            const r = await bulkProductAction(confirmDelete, "delete");
            setConfirmDelete(null);
            return r;
          })
        }
        onClose={() => setConfirmDelete(null)}
      >
        They disappear from your store straight away. Past orders keep their copy of the product. This can’t be undone.
      </ConfirmDialog>

      <PromptDialog
        key={promptKey}
        open={prompt !== null}
        title={
          prompt?.kind === "collection"
            ? `Move ${plural(ids.length, "product")} to a collection`
            : prompt?.on
              ? `Tag ${plural(ids.length, "product")}`
              : `Remove a tag from ${plural(ids.length, "product")}`
        }
        description={prompt?.kind === "collection" ? "Leave empty to take them out of their collection." : undefined}
        label={prompt?.kind === "collection" ? "Collection" : "Tag"}
        confirmLabel={prompt?.kind === "collection" ? "Move" : prompt?.on ? "Add tag" : "Remove tag"}
        suggestions={prompt?.kind === "collection" ? collections : tags}
        allowEmpty={prompt?.kind === "collection"}
        pending={pending}
        onSubmit={(value) => {
          const p = prompt;
          setPrompt(null);
          if (!p) return;
          run(() => (p.kind === "collection" ? bulkProductCollection(ids, value) : bulkProductTag(ids, value, p.on)));
        }}
        onClose={() => setPrompt(null)}
      />
    </div>
  );
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob(["﻿" + text], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  URL.revokeObjectURL(url);
}
