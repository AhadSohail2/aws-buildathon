"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

/**
 * Re-renders the page from the server while `active`. The next refresh is
 * scheduled only after the previous one has finished, so a slow server never
 * gets a pile of overlapping requests.
 */
export function AutoRefresh({ active, everyMs = 4000 }: { active: boolean; everyMs?: number }) {
  const router = useRouter();
  const [paused, setPaused] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!active || paused || refreshing) return;
    const t = setTimeout(() => {
      if (document.visibilityState === "visible") startRefresh(() => router.refresh());
      setTick((n) => n + 1);
    }, everyMs);
    return () => clearTimeout(t);
  }, [active, paused, refreshing, tick, everyMs, router]);
  if (!active) return null;
  return (
    <button
      type="button"
      onClick={() => setPaused((p) => !p)}
      className="inline-flex items-center gap-2 rounded-pill bg-card px-3 py-1 text-xs text-mute ring-1 ring-line"
    >
      <span className={paused ? "size-2 rounded-full bg-mute" : "size-2 animate-pulse rounded-full bg-green"} aria-hidden />
      {paused ? "Live updates paused" : "Live"}
    </button>
  );
}
