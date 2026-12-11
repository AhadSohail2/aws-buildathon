import { appUrl } from "@crackastore/auth/urls";
import { Logo, NavSidebar, Pill, Sidebar, type NavItem } from "@crackastore/ui";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { logoutAction } from "@/app/actions";
import { dashboardCtx } from "@/lib/dashboard";
import { db } from "@/lib/supply/context";
import { whatsappMode } from "@/lib/supply/gateway";

/**
 * Every page here first checks the session (and redirects to sign-in when
 * there is none), so arriving may block on it. Exempt from instant-navigation
 * validation; pages still stream behind Suspense.
 */
export const instant = false;

/** The session read happens inside the boundary so the shell never blocks the route. */
export default function SupplyShellLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<ShellFallback />}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}

function ShellFallback() {
  return (
    <div className="flex min-h-dvh" aria-busy>
      <div className="hidden h-dvh w-62 shrink-0 bg-ink lg:block" />
      <div className="flex-1 px-5 py-8 lg:px-10 lg:py-9">
        <div className="h-20 w-full max-w-96 animate-pulse rounded-card bg-sand" />
        <div className="mt-6 h-72 animate-pulse rounded-card bg-sand" />
      </div>
    </div>
  );
}

async function Shell({ children }: { children: ReactNode }) {
  const ctx = await dashboardCtx("/supply");
  const { pending, demo, low } = await db(ctx, async (tx) => ({
    pending: await tx.supplyApproval.count({ where: { status: "pending" } }),
    demo: (await tx.supplier.count({ where: { isDemo: true } })) + (await tx.supplyProduct.count({ where: { isDemo: true } })),
    low: (await tx.supplyProduct.findMany({ select: { stock: true, lowStockAt: true } })).filter((p) => p.stock <= p.lowStockAt).length,
  }));

  const nav: NavItem[] = [
    { href: "/supply", label: "Overview", icon: "today", exact: true },
    { href: "/supply/approvals", label: "Approvals", icon: "approvals", badge: pending || undefined },
    { href: "/supply/rfqs", label: "Quotes (RFQs)", icon: "quotes" },
    { href: "/supply/orders", label: "Purchase orders", icon: "dispatch" },
    { href: "/supply/suppliers", label: "Suppliers", icon: "suppliers" },
    { href: "/supply/products", label: "Products", icon: "products", badge: low || undefined },
    { href: "/settings", label: "Settings", icon: "settings", exact: true },
    { href: "/settings/api-keys", label: "API keys & MCP", icon: "keys" },
  ];

  const account = (
    <div className="flex flex-col gap-2 px-1 text-sm text-paper/80">
      <span className="truncate" title={ctx.email}>
        {ctx.email}
      </span>
      <div className="flex gap-3 text-xs">
        <a href={`${appUrl("platform")}/admin`} className="underline-offset-2 hover:underline">
          Store admin
        </a>
        <form action={logoutAction}>
          <button type="submit" className="underline-offset-2 hover:underline">
            Log out
          </button>
        </form>
      </div>
    </div>
  );

  const sidebarProps = {
    store: { name: ctx.storeName, host: "Supply Chain" },
    items: nav,
    sectionLabel: "Supply chain",
    homeHref: "/supply",
    account,
  };

  const banner =
    demo > 0 || whatsappMode() === "simulate" ? (
      <div className="mb-6 flex flex-wrap items-center gap-2 text-sm">
        {demo > 0 ? (
          <Pill tone="gold" dot={false}>
            Demo data
          </Pill>
        ) : null}
        {whatsappMode() === "simulate" ? (
          <span className="text-mute">WhatsApp is in simulate mode: messages are recorded here, not sent.</span>
        ) : (
          <span className="text-mute">Messages to demo suppliers are only recorded; suppliers you add get real WhatsApp messages.</span>
        )}
      </div>
    ) : null;

  return (
    <div className="flex min-h-dvh">
      <a
        href="#main"
        className="sr-only z-50 rounded-pill bg-gold px-4 py-2 font-semibold text-ink focus:not-sr-only focus:fixed focus:start-4 focus:top-4"
      >
        Skip to content
      </a>
      <div className="sticky top-0 hidden h-dvh lg:block">
        <Suspense fallback={<Sidebar {...sidebarProps} />}>
          <NavSidebar {...sidebarProps} />
        </Suspense>
      </div>

      <div className="min-w-0 flex-1">
        <div data-surface="dark" className="bg-ink px-5 pt-4 pb-3 text-paper lg:hidden">
          <div className="flex items-center justify-between gap-3">
            <Logo />
            <span className="truncate text-sm text-paper/70">{ctx.storeName}</span>
          </div>
          <nav aria-label="Main" className="-mx-5 mt-3 overflow-x-auto px-5">
            <ul className="flex gap-1.5">
              {nav.map((n) => (
                <li key={n.href}>
                  <Link href={n.href} className="block rounded-pill bg-ink-2 px-3 py-1.5 text-sm whitespace-nowrap text-paper/85">
                    {n.label}
                    {n.badge ? <span className="ms-1.5 font-mono text-gold">{n.badge}</span> : null}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <main id="main" className="mx-auto w-full max-w-[96rem] px-5 py-8 lg:px-10 lg:py-9">
          {banner}
          {children}
        </main>
      </div>
    </div>
  );
}
