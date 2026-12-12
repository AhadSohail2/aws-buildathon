"use client";

import { Check, MoreHorizontal } from "lucide-react";
import Link from "next/link";
import { useId, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cx } from "../lib/cx";
import { moveFocus, usePopover, useWhenPlaced } from "../lib/use-popover";

export type MenuEntry =
  | {
      kind?: "item";
      id: string;
      label: ReactNode;
      icon?: ReactNode;
      /** Short text on the right, e.g. a count. */
      hint?: ReactNode;
      /** Second line under the label. */
      description?: ReactNode;
      onSelect?: () => void;
      /** Render as a link instead of a button. */
      href?: string;
      /** Open the link in a new tab. */
      newTab?: boolean;
      disabled?: boolean;
      /** Destructive action (red). */
      danger?: boolean;
      /** Shows a tick, e.g. the current status or an applied label. */
      checked?: boolean;
    }
  | { kind: "separator"; id: string }
  | { kind: "heading"; id: string; label: ReactNode };

export interface MenuProps {
  /** Accessible name for the menu, e.g. "Actions for 3 orders". */
  label: string;
  /** Contents of the trigger button. */
  trigger: ReactNode;
  /** Classes for the trigger (use buttonClassName for a button look). */
  triggerClassName?: string;
  /** Accessible name for an icon-only trigger. */
  triggerLabel?: string;
  entries: MenuEntry[];
  align?: "start" | "end";
  disabled?: boolean;
  className?: string;
  /** Menu panel width class; defaults to w-64. */
  panelClassName?: string;
}

const ITEM = '[role^="menuitem"]:not([aria-disabled="true"])';

/** Button that opens a list of actions. Keyboard: arrows, Home/End, Escape. */
export function Menu({ label, trigger, triggerClassName, triggerLabel, entries, align = "start", disabled, className, panelClassName }: MenuProps) {
  const { open, setOpen, close, placed, style, root, trigger: triggerRef, panel } = usePopover({ align });
  const menuId = useId();
  const items = () => [...(panel.current?.querySelectorAll<HTMLElement>(ITEM) ?? [])];

  useWhenPlaced(open, placed, () => items()[0]?.focus());

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "Tab") setOpen(false);
    else if (moveFocus(items(), e.key)) e.preventDefault();
  };

  return (
    <div ref={root} className={cx("relative inline-flex", className)}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={triggerLabel}
        title={triggerLabel}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className={triggerClassName}
      >
        {trigger}
      </button>
      {open
        ? createPortal(
            <div
              ref={panel}
              id={menuId}
              role="menu"
              aria-label={label}
              onKeyDown={onKey}
              style={style}
              className={cx(
                // Portal to body so page-enter transforms / later cards can't cover the panel.
                "z-[100] overflow-y-auto overscroll-contain rounded-row border border-line bg-card p-1.5 text-ink shadow-pop",
                panelClassName ?? "w-64",
              )}
            >
              {entries.map((entry) => {
                if (entry.kind === "separator") return <div key={entry.id} role="separator" className="-mx-1.5 my-1.5 border-t border-line" />;
                if (entry.kind === "heading")
                  return (
                    <p key={entry.id} className="px-2.5 pt-2 pb-1 text-2xs font-semibold tracking-label text-mute uppercase">
                      {entry.label}
                    </p>
                  );
                const itemClass = cx(
                  "flex min-h-9 w-full items-center gap-2.5 rounded-input px-2.5 py-1.5 text-start text-sm outline-none transition-colors",
                  "[&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:stroke-[1.75]",
                  entry.disabled
                    ? "cursor-not-allowed text-mute/60"
                    : entry.danger
                      ? "text-red hover:bg-red-soft focus-visible:bg-red-soft"
                      : "hover:bg-sand/70 focus-visible:bg-sand/70",
                );
                const content = (
                  <>
                    {entry.icon ? <span aria-hidden className={cx("flex", entry.danger ? "text-red" : "text-mute")}>{entry.icon}</span> : null}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{entry.label}</span>
                      {entry.description ? <span className="block truncate text-xs text-mute">{entry.description}</span> : null}
                    </span>
                    {entry.hint !== undefined ? <span className="font-mono text-xs text-mute">{entry.hint}</span> : null}
                    {entry.checked !== undefined ? (
                      <Check aria-hidden className={cx("text-green", !entry.checked && "invisible")} />
                    ) : null}
                  </>
                );
                const role = entry.checked !== undefined ? "menuitemcheckbox" : "menuitem";
                if (entry.href && !entry.disabled)
                  return (
                    <Link
                      key={entry.id}
                      href={entry.href}
                      role={role}
                      aria-checked={entry.checked}
                      tabIndex={-1}
                      target={entry.newTab ? "_blank" : undefined}
                      rel={entry.newTab ? "noreferrer" : undefined}
                      onClick={() => setOpen(false)}
                      className={itemClass}
                    >
                      {content}
                    </Link>
                  );
                return (
                  <button
                    key={entry.id}
                    type="button"
                    role={role}
                    aria-checked={entry.checked}
                    aria-disabled={entry.disabled || undefined}
                    tabIndex={-1}
                    onClick={() => {
                      if (entry.disabled) return;
                      setOpen(false);
                      entry.onSelect?.();
                    }}
                    className={itemClass}
                  >
                    {content}
                  </button>
                );
              })}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

/** The "⋯" button at the end of a table row. */
export function RowMenu({ label, entries, disabled }: { label: string; entries: MenuEntry[]; disabled?: boolean }) {
  return (
    <Menu
      label={label}
      triggerLabel={`More actions: ${label}`}
      trigger={<MoreHorizontal aria-hidden className="size-4.5" />}
      triggerClassName="inline-flex size-8 items-center justify-center rounded-full text-mute transition hover:bg-sand hover:text-ink aria-expanded:bg-sand aria-expanded:text-ink"
      entries={entries}
      align="end"
      disabled={disabled}
    />
  );
}
