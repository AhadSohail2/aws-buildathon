"use client";

import { IconButton, cx } from "@crackastore/ui";
import {
  BadgeCheck,
  Columns3,
  Copy,
  Eye,
  EyeOff,
  Boxes,
  GalleryHorizontal,
  Grid3x3,
  GripVertical,
  HelpCircle,
  Image as ImageIcon,
  LayoutGrid,
  LayoutTemplate,
  Lock,
  Megaphone,
  MousePointerClick,
  PackageOpen,
  PanelBottom,
  PanelTop,
  Plus,
  Quote,
  Rows3,
  SeparatorHorizontal,
  ShoppingBag,
  Sparkles,
  Trash2,
  Type,
  X,
} from "lucide-react";
import { useState, type ComponentType } from "react";
import type { Block, BlockType } from "@/lib/storefront/blocks";
import { BLOCK_DEFS } from "@/lib/storefront/schema";

export const BLOCK_ICONS: Record<BlockType, ComponentType<{ className?: string; "aria-hidden"?: boolean }>> = {
  announcement: Megaphone,
  header: PanelTop,
  hero: LayoutTemplate,
  featured: ShoppingBag,
  collections: LayoutGrid,
  banner: ImageIcon,
  imagetext: Columns3,
  features: Sparkles,
  trust: BadgeCheck,
  reviews: Quote,
  faq: HelpCircle,
  gallery: GalleryHorizontal,
  cta: MousePointerClick,
  richtext: Type,
  spacer: SeparatorHorizontal,
  footer: PanelBottom,
  "product-main": PackageOpen,
  related: Boxes,
  "collection-main": Grid3x3,
};

/** A short hint under each section name so similar sections are easy to tell apart. */
function summary(b: Block): string {
  switch (b.type) {
    case "hero":
      return b.headline;
    case "announcement":
      return b.text;
    case "featured":
    case "collections":
    case "reviews":
    case "faq":
    case "gallery":
    case "features":
    case "trust":
    case "imagetext":
    case "banner":
    case "cta":
    case "richtext":
      return b.title;
    case "header":
      return `${b.links.length} menu link${b.links.length === 1 ? "" : "s"}`;
    case "footer":
      return b.text;
    case "spacer":
      return b.divider ? "With a line" : "";
    case "product-main":
      return "The product being viewed";
    case "collection-main":
      return "The collection being viewed";
    case "related":
      return b.title;
  }
}

export function SectionsPanel({
  title,
  blocks,
  selectedId,
  onSelect,
  onReorder,
  onToggle,
  onDuplicate,
  onDelete,
  onAdd,
  addable,
  required,
  note,
}: {
  /** Section types this page can add. */
  addable: BlockType[];
  /** A template's main section: can't be hidden, duplicated or deleted. */
  required?: BlockType;
  /** Shown under the list, e.g. where the header is edited. */
  note: string;
  title: string;
  blocks: Block[];
  selectedId?: string;
  onSelect: (id: string) => void;
  onReorder: (from: number, to: number) => void;
  onToggle: (id: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onAdd: (type: BlockType) => void;
}) {
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const [picking, setPicking] = useState(false);
  const present = new Set(blocks.map((b) => b.type));

  return (
    <div className="flex flex-col">
      <p className="px-1 font-mono text-2xs tracking-label text-mute uppercase">{title}</p>
      <ul className="mt-2 flex flex-col gap-1" aria-label="Sections">
        {blocks.map((b, i) => {
          const active = b.id === selectedId;
          const pinned = Boolean(BLOCK_DEFS[b.type].singleton);
          const locked = b.type === required;
          const unique = pinned || Boolean(BLOCK_DEFS[b.type].unique);
          const Icon = BLOCK_ICONS[b.type];
          const label = BLOCK_DEFS[b.type].label;
          const hint = summary(b);
          return (
            <li
              key={b.id}
              draggable={!pinned}
              onDragStart={(e) => {
                setDragFrom(i);
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", b.id);
              }}
              onDragOver={(e) => {
                if (dragFrom === null) return;
                e.preventDefault();
                setDragOver(i);
              }}
              onDragLeave={() => setDragOver((o) => (o === i ? null : o))}
              onDrop={(e) => {
                e.preventDefault();
                if (dragFrom !== null && dragFrom !== i) onReorder(dragFrom, i);
                setDragFrom(null);
                setDragOver(null);
              }}
              onDragEnd={() => {
                setDragFrom(null);
                setDragOver(null);
              }}
              className={cx(
                "group relative rounded-input border transition-colors",
                active ? "border-gold bg-gold-wash" : "border-transparent hover:bg-paper",
                dragFrom === i && "opacity-40",
                dragOver === i && dragFrom !== null && dragFrom !== i && (dragFrom < i ? "border-b-2 border-b-ink" : "border-t-2 border-t-ink"),
              )}
            >
              <div className="flex items-center gap-1.5 py-1.5 ps-1.5 pe-1">
                <span className={cx("flex size-6 shrink-0 items-center justify-center", pinned ? "text-mute/40" : "cursor-grab text-mute/70 active:cursor-grabbing")} aria-hidden>
                  {pinned ? <Icon className="size-3.5" aria-hidden /> : <GripVertical className="size-4" />}
                </span>
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSelect(b.id)}
                  onKeyDown={(e) => {
                    // Alt+Arrow moves the section, like most list editors.
                    if (pinned || !e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
                    e.preventDefault();
                    const j = e.key === "ArrowUp" ? i - 1 : i + 1;
                    if (j >= 0 && j < blocks.length) onReorder(i, j);
                  }}
                  title={pinned ? undefined : "Drag to reorder, or Alt+↑/↓"}
                  className="min-w-0 flex-1 py-0.5 text-start"
                >
                  <span className={cx("block truncate text-md", active && "font-semibold", !b.visible && "text-mute line-through")}>{label}</span>
                  {hint ? <span className="block truncate text-xs text-mute">{hint}</span> : null}
                </button>
                <span className={cx("flex items-center", !active && "opacity-0 group-focus-within:opacity-100 group-hover:opacity-100")}>
                  {!unique ? <IconButton label={`Duplicate ${label}`} tone="ghost" size="sm" icon={<Copy aria-hidden />} onClick={() => onDuplicate(b.id)} /> : null}
                  {!locked ? <IconButton label={`Delete ${label}`} tone="ghost" size="sm" icon={<Trash2 aria-hidden />} onClick={() => onDelete(b.id)} /> : null}
                </span>
                {locked ? (
                  <span className="flex size-8 items-center justify-center text-mute" title="Every product page needs this section">
                    <Lock aria-hidden className="size-3.5" />
                    <span className="sr-only">Always shown</span>
                  </span>
                ) : (
                <IconButton
                  label={b.visible ? `Hide ${label}` : `Show ${label}`}
                  tone="ghost"
                  size="sm"
                  aria-pressed={!b.visible}
                  className={active ? "text-gold" : undefined}
                  icon={b.visible ? <Eye aria-hidden /> : <EyeOff aria-hidden />}
                  onClick={() => onToggle(b.id)}
                />
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {picking ? (
        <div className="mt-3 rounded-row border border-line bg-paper p-2">
          <div className="flex items-center justify-between px-1.5 pb-1.5">
            <p className="text-sm font-semibold">Add a section</p>
            <IconButton label="Close" tone="ghost" size="sm" icon={<X aria-hidden />} onClick={() => setPicking(false)} />
          </div>
          <ul className="flex flex-col gap-0.5">
            {addable.map((type) => {
              const def = BLOCK_DEFS[type];
              const Icon = BLOCK_ICONS[type];
              const taken = Boolean(def.singleton || def.unique) && present.has(type);
              return (
                <li key={type}>
                  <button
                    type="button"
                    disabled={taken}
                    onClick={() => {
                      onAdd(type);
                      setPicking(false);
                    }}
                    className="flex w-full items-start gap-3 rounded-segment px-2 py-2 text-start hover:bg-card disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-segment bg-card text-ink">
                      <Icon aria-hidden className="size-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold">{def.label}{taken ? " · added" : ""}</span>
                      <span className="block text-xs text-mute">{def.description}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setPicking(true)}
          className="mt-3 flex h-11 items-center justify-center gap-2 rounded-input border border-dashed border-line text-sm font-medium text-mute hover:border-mute hover:text-ink"
        >
          <Plus aria-hidden className="size-4" /> Add section
        </button>
      )}
      <p className="mt-3 flex items-start gap-1.5 px-1 text-2xs text-mute">
        <Rows3 aria-hidden className="mt-px size-3 shrink-0" /> {note}
      </p>
    </div>
  );
}
