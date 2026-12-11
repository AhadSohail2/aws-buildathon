"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Re-renders the page from the server every few seconds while `active`. */
export function AutoRefresh({ active, everyMs = 3000 }: { active: boolean; everyMs?: number }) {
  const router = useRouter();
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (!active || paused) return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, everyMs);
    return () => clearInterval(t);
  }, [active, paused, everyMs, router]);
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
