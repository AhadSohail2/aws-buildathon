import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "../lib/cx";
import { buttonClassName } from "./Button";

export interface FilterTab {
  href: string;
  label: ReactNode;
  count?: number;
  active?: boolean;
}

/** Status tabs above a list; each is a link so filters live in the URL. */
export function FilterTabs({ tabs, label, className }: { tabs: FilterTab[]; label: string; className?: string }) {
  return (
    <nav aria-label={label} className={className}>
      <ul className="flex flex-wrap gap-1.5">
        {tabs.map((t) => (
          <li key={t.href}>
            <Link
              href={t.href}
              scroll={false}
              aria-current={t.active ? "page" : undefined}
              className={cx(
                "inline-flex h-9 items-center gap-2 rounded-pill px-3.5 text-sm transition",
                t.active ? "bg-brand font-semibold text-brand-fg" : "bg-card text-ink ring-1 ring-line hover:bg-paper",
              )}
            >
              {t.label}
              {t.count !== undefined ? <span className={cx("font-mono text-xs", t.active ? "text-brand-fg/80" : "text-mute")}>{t.count}</span> : null}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** "1–50 of 230" with Newer/Older links. */
export function Pagination({
  page,
  perPage,
  total,
  prevHref,
  nextHref,
  className,
}: {
  page: number;
  perPage: number;
  total: number;
  prevHref?: string;
  nextHref?: string;
  className?: string;
}) {
  if (total <= perPage) return null;
  const from = (page - 1) * perPage + 1;
  const to = Math.min(page * perPage, total);
  return (
    <nav aria-label="Pages" className={cx("flex items-center justify-between gap-3 border-t border-line pt-4 text-sm", className)}>
      <span className="text-mute">
        {from.toLocaleString("en-US")}–{to.toLocaleString("en-US")} of {total.toLocaleString("en-US")}
      </span>
      <span className="flex gap-2">
        {prevHref ? (
          <Link href={prevHref} className={buttonClassName({ variant: "secondary", size: "sm" })}>
            <ChevronLeft aria-hidden />
            Previous
          </Link>
        ) : null}
        {nextHref ? (
          <Link href={nextHref} className={buttonClassName({ variant: "secondary", size: "sm" })}>
            Next
            <ChevronRight aria-hidden />
          </Link>
        ) : null}
      </span>
    </nav>
  );
}

/** Friendly "nothing here" block for lists. */
export function EmptyState({ title, children, action, className }: { title: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx("flex flex-col items-center py-12 text-center", className)}>
      <p className="font-display text-title font-semibold">{title}</p>
      {children ? <div className="mt-1 max-w-md text-sm text-mute">{children}</div> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

/** Pager with buttons for lists paged in the browser (selection across pages). */
export function Pager({
  page,
  perPage,
  total,
  onPage,
  className,
}: {
  page: number;
  perPage: number;
  total: number;
  onPage: (page: number) => void;
  className?: string;
}) {
  if (total <= perPage) return null;
  const pages = Math.ceil(total / perPage);
  const from = (page - 1) * perPage + 1;
  const to = Math.min(page * perPage, total);
  return (
    <nav aria-label="Pages" className={cx("flex items-center justify-between gap-3 border-t border-line pt-4 text-sm", className)}>
      <span className="text-mute">
        {from}–{to} of {total}
      </span>
      <span className="flex gap-2">
        <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} className={buttonClassName({ variant: "secondary", size: "sm" })}>
          <ChevronLeft aria-hidden />
          Previous
        </button>
        <button type="button" disabled={page >= pages} onClick={() => onPage(page + 1)} className={buttonClassName({ variant: "secondary", size: "sm" })}>
          Next
          <ChevronRight aria-hidden />
        </button>
      </span>
    </nav>
  );
}
