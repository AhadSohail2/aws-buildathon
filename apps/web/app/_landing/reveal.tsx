"use client";

import { cx } from "@crackastore/ui";
import { useEffect, useRef, useState, type ElementType, type ReactNode } from "react";

/**
 * Fades content up when it scrolls into view. Without JS, or with reduced
 * motion, the content is simply visible.
 */
export function Reveal({
  as: Tag = "div",
  delay = 0,
  className,
  children,
}: {
  as?: ElementType;
  /** Milliseconds, for staggering siblings. */
  delay?: number;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -10% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <Tag
      ref={ref}
      data-visible={visible}
      style={{ transitionDelay: `${delay}ms` }}
      className={cx(
        "motion-safe:transition-[opacity,transform] motion-safe:duration-700 motion-safe:[transition-timing-function:cubic-bezier(0.22,1,0.36,1)]",
        "motion-safe:data-[visible=false]:translate-y-3 motion-safe:data-[visible=false]:opacity-0",
        className,
      )}
    >
      {children}
    </Tag>
  );
}
