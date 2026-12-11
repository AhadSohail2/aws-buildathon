"use client";

import { useSyncExternalStore } from "react";

/**
 * Items in the bag, shown on the header's bag icon. Store pages are static
 * and cached, so the count lives in a small readable cookie the cart pages
 * keep up to date (see setBagCount) instead of making every page dynamic.
 */

const COOKIE = "kb_bag_n";
const EVENT = "kb:bag";

function read(): number {
  const m = document.cookie.match(/(?:^|;\s*)kb_bag_n=(\d{1,3})/);
  return m ? Number(m[1]) : 0;
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("focus", onChange);
  window.addEventListener("pageshow", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("focus", onChange);
    window.removeEventListener("pageshow", onChange);
  };
}

/** Record the bag size for this store (host-only cookie) and refresh badges. */
export function setBagCount(n: number) {
  const value = Math.max(0, Math.min(999, Math.floor(n)));
  document.cookie = `${COOKIE}=${value}; path=/; max-age=${60 * 60 * 24 * 30}; samesite=lax`;
  window.dispatchEvent(new Event(EVENT));
}

export function addToBagCount(n: number) {
  setBagCount(read() + n);
}

export function BagCount() {
  const n = useSyncExternalStore(subscribe, read, () => 0);
  if (!n) return null;
  return (
    <span
      aria-hidden
      className="absolute -end-1.5 -top-1.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-store-primary px-1 text-2xs font-semibold text-store-on-primary"
    >
      {n > 99 ? "99+" : n}
    </span>
  );
}

/** Reads the count for an accessible label next to the icon. */
export function useBagCount() {
  return useSyncExternalStore(subscribe, read, () => 0);
}
