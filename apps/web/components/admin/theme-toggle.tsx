"use client";

import { Moon, Sun } from "lucide-react";
import { useCallback, useEffect, useState, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import { cx } from "@crackastore/ui";

type Theme = "light" | "dark";
const KEY = "crackastore-theme";

/** Runs in <head> before paint so the saved theme never flashes. */
export const themeInitScript = `try{var t=localStorage.getItem("${KEY}");if(!t)t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.classList.toggle("dark",t==="dark")}catch(e){}`;

export function useTheme() {
  const [theme, setTheme] = useState<Theme>("light");
  useEffect(() => {
    setTheme(document.documentElement.classList.contains("dark") ? "dark" : "light");
  }, []);

  const toggle = useCallback((e?: MouseEvent) => {
    const next: Theme = document.documentElement.classList.contains("dark") ? "light" : "dark";
    const apply = () => {
      document.documentElement.classList.toggle("dark", next === "dark");
      try {
        localStorage.setItem(KEY, next);
      } catch {
        /* private mode */
      }
      setTheme(next);
    };

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { ready: Promise<void> };
    };

    if (!doc.startViewTransition || reduce) {
      apply();
      return;
    }

    const x = e?.clientX ?? window.innerWidth - 40;
    const y = e?.clientY ?? 36;
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    doc
      .startViewTransition(() => flushSync(apply))
      .ready.then(() => {
        document.documentElement.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
          {
            duration: 560,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            pseudoElement: "::view-transition-new(root)",
          },
        );
      })
      .catch(() => {});
  }, []);

  return { theme, toggle };
}

/** Sun / moon control; expands the new theme with a circular view transition. */
export function ThemeToggle({ className }: { className?: string }) {
  const { theme, toggle } = useTheme();
  const dark = theme === "dark";

  return (
    <button
      type="button"
      className={cx(
        "relative inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-line bg-card text-ink transition",
        "hover:border-brand active:scale-95",
        className,
      )}
      role="switch"
      aria-checked={dark}
      aria-label="Night mode"
      title={dark ? "Switch to light" : "Switch to night"}
      onClick={toggle}
    >
      <span className="relative size-5">
        <Sun
          aria-hidden
          className={cx(
            "absolute inset-0 size-5 transition duration-200",
            dark ? "scale-75 opacity-0" : "scale-100 opacity-100",
          )}
        />
        <Moon
          aria-hidden
          className={cx(
            "absolute inset-0 size-5 text-gold transition duration-200",
            dark ? "scale-100 opacity-100" : "scale-75 opacity-0",
          )}
        />
      </span>
    </button>
  );
}
