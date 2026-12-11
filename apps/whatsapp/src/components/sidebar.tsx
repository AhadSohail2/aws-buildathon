"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { NAV_ITEMS } from "@/lib/nav";
import { logoutAction } from "@/app/actions/auth";

export function Sidebar({
  storeName,
  userEmail,
  platformUrl,
}: {
  storeName: string;
  userEmail: string;
  /** Link back to the platform admin (orders, products, settings…). */
  platformUrl: string;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <>
      <div className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] px-4 py-3 lg:hidden">
        <span className="text-lg font-semibold tracking-tight text-[var(--ink)]">
          Wapas
        </span>
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          className="rounded-md border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--ink)]"
          aria-expanded={open}
          aria-controls="app-sidebar"
        >
          Menu
        </button>
      </div>

      <aside
        id="app-sidebar"
        className={`${
          open ? "flex" : "hidden"
        } w-full flex-col border-b border-[var(--border)] bg-[var(--surface)] lg:flex lg:h-screen lg:w-60 lg:shrink-0 lg:border-b-0 lg:border-r`}
      >
        <div className="hidden px-5 py-6 lg:block">
          <p className="text-xl font-semibold tracking-tight text-[var(--ink)]">
            Wapas
          </p>
          <p className="mt-1 text-sm text-[var(--muted)]">{storeName}</p>
        </div>

        <nav className="flex flex-1 flex-col gap-1 px-3 py-3 lg:py-0">
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.key}
                href={item.href}
                onClick={() => setOpen(false)}
                className={`rounded-md px-3 py-2 text-sm transition-colors ${
                  active
                    ? "bg-[var(--accent-soft)] font-medium text-[var(--ink)]"
                    : "text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-[var(--border)] px-3 pt-3">
          <a
            href={platformUrl}
            className="block rounded-md px-3 py-2 text-sm text-[var(--muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--ink)]"
          >
            Back to store admin
          </a>
          <p className="truncate px-3 py-2 text-xs text-[var(--muted)]" title={userEmail}>
            {userEmail}
          </p>
        </div>

        <form action={logoutAction} className="p-3">
          <button
            type="submit"
            className="w-full rounded-md border border-[var(--border)] px-3 py-2 text-left text-sm text-[var(--muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--ink)]"
          >
            Log out
          </button>
        </form>
      </aside>
    </>
  );
}
