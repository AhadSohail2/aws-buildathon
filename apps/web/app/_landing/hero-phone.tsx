"use client";

import { Money, PhoneFrame, Pill, Timeline, cx, type StoreTheme, type TimelineStep } from "@crackastore/ui";
import { Check } from "lucide-react";
import { useEffect, useState } from "react";

const THEME: StoreTheme = { primary: "#9C3D2A", background: "#F7EFE2", accent: "#E2A93B", secondary: "#2D6A6A", onPrimary: "#FFFCF5" };

const STAGES = ["Order placed", "Packed", "Handed to PostEx", "Out for delivery", "Delivered · cash collected"];

/**
 * The hero phone: a COD order moving through its journey on a loop.
 * Illustrative only (example shop and amounts); stays still when the
 * visitor prefers reduced motion.
 */
export function HeroPhone() {
  const [stage, setStage] = useState(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setStage((s) => (s + 1) % (STAGES.length + 1)), 1600);
    return () => window.clearInterval(id);
  }, []);

  const shown = Math.min(stage, STAGES.length - 1);
  const steps: TimelineStep[] = STAGES.map((title, i) => ({
    id: title,
    title,
    status: i < shown ? "done" : i === shown ? (shown === STAGES.length - 1 ? "done" : "current") : "upcoming",
  }));
  const delivered = shown === STAGES.length - 1;

  return (
    <div aria-hidden className="pointer-events-none select-none" style={{ zoom: 0.82 }}>
      <PhoneFrame theme={THEME}>
        <section className="-mx-5 bg-store-primary px-5 pt-4 pb-5 text-store-on-primary">
          <span className="flex size-10 items-center justify-center rounded-full bg-store-on-primary text-store-primary">
            <Check className="size-5 stroke-3" />
          </span>
          <p className="mt-3 font-display text-title font-semibold">Order placed.</p>
          <p className="text-xs opacity-85">
            #1042 · Keep <Money amount={665000} variant="inherit" /> ready
          </p>
        </section>
        <p className="mt-4 font-display text-lg font-semibold">Parcel journey</p>
        <Timeline className="mt-3" label="Parcel journey" steps={steps} />
        <div className={cx("mt-4 transition-opacity duration-500", delivered ? "opacity-100" : "opacity-0")}>
          <Pill tone="green" size="md">
            Cash collected · in your next payout
          </Pill>
        </div>
      </PhoneFrame>
    </div>
  );
}
