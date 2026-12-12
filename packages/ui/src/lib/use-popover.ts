"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";

/**
 * Floating panel anchored to a trigger. The panel is fixed to the viewport so
 * scrolling containers (wide tables, cards) never clip it, flips upwards when
 * there is no room below, and closes on outside click or page scroll.
 */
export function usePopover<T extends HTMLElement = HTMLButtonElement>({
  align = "start",
  matchWidth = false,
}: { align?: "start" | "end"; matchWidth?: boolean } = {}) {
  const [open, setOpen] = useState(false);
  const [style, setStyle] = useState<CSSProperties>({ visibility: "hidden" });
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<T>(null);
  const panel = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const b = trigger.current?.getBoundingClientRect();
      const p = panel.current;
      if (!b || !p) return;
      const rtl = getComputedStyle(p).direction === "rtl";
      const toEnd = (align === "end") !== rtl;
      const gap = 6;
      const edge = 8;
      const below = window.innerHeight - b.bottom - gap - edge;
      const above = b.top - gap - edge;
      const up = p.scrollHeight > below && above > below;
      setStyle({
        position: "fixed",
        top: up ? undefined : b.bottom + gap,
        bottom: up ? window.innerHeight - b.top + gap : undefined,
        left: toEnd ? undefined : Math.min(Math.max(edge, b.left), window.innerWidth - p.offsetWidth - edge),
        right: toEnd ? Math.max(edge, window.innerWidth - b.right) : undefined,
        minWidth: matchWidth ? b.width : undefined,
        maxHeight: Math.max(160, Math.min(420, up ? above : below)),
      });
    };
    place();
    const onPointer = (e: PointerEvent) => {
      const t = e.target as Node;
      // Panel may be portaled to document.body (outside root).
      if (root.current?.contains(t) || panel.current?.contains(t)) return;
      setOpen(false);
    };
    const onScroll = (e: Event) => {
      if (!panel.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", place);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", place);
      setStyle({ visibility: "hidden" });
    };
  }, [open, align, matchWidth]);

  const placed = style.position === "fixed";

  /** Close and give focus back to the trigger. */
  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };

  return { open, setOpen, close, placed, style, root, trigger, panel };
}

/** Runs `fn` once the panel is open and positioned (hidden panels can't take focus). */
export function useWhenPlaced(open: boolean, placed: boolean, fn: () => void) {
  const ref = useRef(fn);
  useEffect(() => {
    ref.current = fn;
  });
  useEffect(() => {
    if (open && placed) ref.current();
  }, [open, placed]);
}

/** Arrow/Home/End movement between focusable items in a list. */
export function moveFocus(items: HTMLElement[], key: string): boolean {
  const at = items.indexOf(document.activeElement as HTMLElement);
  const go = (i: number) => items[(i + items.length) % items.length]?.focus();
  if (key === "ArrowDown") go(at + 1);
  else if (key === "ArrowUp") go(at < 0 ? items.length - 1 : at - 1);
  else if (key === "Home") go(0);
  else if (key === "End") go(items.length - 1);
  else return false;
  return true;
}
