import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "../lib/cx";

export interface NavTab {
  href: string;
  label: ReactNode;
}

/**
 * Page-level tabs that navigate (settings sections). Same look as the dark
 * Segmented control, but each tab is a link and the current one carries
 * aria-current="page".
 */
export function NavTabs({
  tabs,
  current,
  label,
  className,
}: {
  tabs: NavTab[];
  /** href of the active tab. */
  current: string;
  label: string;
  className?: string;
}) {
  return (
    <nav aria-label={label} className={className}>
      <ul className="inline-flex flex-wrap items-center gap-0.5 rounded-pill bg-sand/60 p-1">
        {tabs.map((t) => {
          const active = t.href === current;
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "inline-flex h-9 items-center rounded-pill px-4 text-sm font-medium whitespace-nowrap transition",
                  active ? "bg-brand text-brand-fg" : "text-mute hover:text-ink",
                )}
              >
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
