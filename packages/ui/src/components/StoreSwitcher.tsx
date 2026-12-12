"use client";

import { Check, ChevronsUpDown, Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { cx } from "../lib/cx";
import { Avatar } from "./Brand";

export interface StoreOption {
  id: string;
  name: string;
  host: string;
}

export interface StoreSwitcherProps {
  stores: StoreOption[];
  activeId: string;
  /** Called with the chosen store id (not called for the active store). */
  onSelect: (id: string) => void;
  /** Disable while a switch is in flight. */
  pending?: boolean;
  /** Where "Create a new store" goes; omit to hide it. */
  createHref?: string;
  className?: string;
}

const initial = (name: string) => name.charAt(0).toUpperCase();

/** The store card at the top of the admin sidebar; opens a menu of the merchant's stores. */
export function StoreSwitcher({ stores, activeId, onSelect, pending, createHref, className }: StoreSwitcherProps) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const active = stores.find((s) => s.id === activeId) ?? stores[0];

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    // Focus the current store so arrow keys start from there.
    root.current?.querySelector<HTMLElement>('[role="menu"] [aria-checked="true"]')?.focus();
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open]);

  if (!active) return null;

  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };

  const onMenuKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const items = [...(root.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])];
    const at = items.indexOf(document.activeElement as HTMLElement);
    const move = (i: number) => {
      e.preventDefault();
      items[(i + items.length) % items.length]?.focus();
    };
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "ArrowDown") move(at + 1);
    else if (e.key === "ArrowUp") move(at - 1);
    else if (e.key === "Home") move(0);
    else if (e.key === "End") move(items.length - 1);
    else if (e.key === "Tab") setOpen(false);
  };

  return (
    <div ref={root} className={cx("relative", className)}>
      <button
        ref={trigger}
        type="button"
        disabled={pending}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`Current store: ${active.name}. Switch store`}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className={cx(
          "flex w-full items-center gap-3 rounded-row bg-paper p-3 text-start text-ink transition hover:bg-brand-soft disabled:opacity-70",
          open && "bg-brand-soft",
        )}
      >
        <Avatar tone="brand">{initial(active.name)}</Avatar>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-medium">{active.name}</span>
          <span className="block truncate font-mono text-2xs text-mute">{active.host}</span>
        </span>
        <ChevronsUpDown aria-hidden className="size-4 shrink-0 stroke-[1.75] text-mute" />
      </button>

      {open ? (
        <div
          id={menuId}
          role="menu"
          aria-label="Your stores"
          onKeyDown={onMenuKey}
          className="absolute inset-x-0 top-full z-30 mt-2 rounded-row border border-line bg-card p-1.5 shadow-pop"
        >
          <p className="px-2.5 pt-1.5 pb-1 text-2xs font-bold tracking-label text-mute uppercase">Your stores</p>
          <ul className="flex max-h-72 flex-col gap-0.5 overflow-y-auto">
            {stores.map((s) => {
              const current = s.id === active.id;
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={current}
                    tabIndex={-1}
                    onClick={() => {
                      setOpen(false);
                      if (!current) onSelect(s.id);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-input px-2.5 py-2 text-start outline-none hover:bg-brand-soft focus-visible:bg-brand-soft"
                  >
                    <Avatar size="sm" tone={current ? "brand" : "gold"}>
                      {initial(s.name)}
                    </Avatar>
                    <span className="min-w-0 flex-1">
                      <span className={cx("block truncate text-sm", current ? "font-semibold text-ink" : "text-ink/85")}>{s.name}</span>
                      <span className="block truncate font-mono text-2xs text-mute">{s.host}</span>
                    </span>
                    {current ? <Check aria-hidden className="size-4 shrink-0 text-brand" /> : null}
                  </button>
                </li>
              );
            })}
          </ul>
          {createHref ? (
            <>
              <div className="mx-2 my-1.5 border-t border-line" />
              <Link
                href={createHref}
                role="menuitem"
                tabIndex={-1}
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 rounded-input px-2.5 py-2 text-sm text-ink/85 outline-none hover:bg-brand-soft hover:text-ink focus-visible:bg-brand-soft"
              >
                <span className="inline-flex size-7 items-center justify-center rounded-segment border border-dashed border-line">
                  <Plus aria-hidden className="size-4" />
                </span>
                Create a new store
              </Link>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
