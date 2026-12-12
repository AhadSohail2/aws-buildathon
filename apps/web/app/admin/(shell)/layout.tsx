import { appUrl } from "@crackastore/auth/urls";
import { Logo, NavSidebar, Sidebar, type NavItem } from "@crackastore/ui";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { AccountMenu } from "@/components/admin/account-menu";
import { AdminStoreSwitcher } from "@/components/admin/store-switcher";
import { PageTransition } from "@/components/admin/page-transition";
import { ThemeToggle } from "@/components/admin/theme-toggle";
import { getAdminContext } from "@/lib/data/tenant";

/** Session and dashboard counts are per-request; do not prerender the shell. */
export const instant = false;

/** The session read happens inside the boundary so the shell never blocks the route. */
export default function AdminShellLayout({ children }: LayoutProps<"/admin">) {
  return (
    <Suspense fallback={<ShellFallback />}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}

function ShellFallback() {
  return (
    <div className="flex min-h-dvh" aria-busy>
      <div className="hidden h-dvh w-[252px] shrink-0 border-e border-line bg-card lg:block" />
      <div className="flex-1 px-8 py-8">
        <div className="h-20 w-96 animate-pulse rounded-card bg-sand" />
        <div className="mt-6 h-72 animate-pulse rounded-card bg-sand" />
      </div>
    </div>
  );
}

async function Shell({ children }: { children: ReactNode }) {
  const { tenant, user, stores, repo } = await getAdminContext();
  const dashboard = await repo.getDashboard();

  const nav: NavItem[] = [
    { href: "/admin", label: "Today", icon: "today", exact: true, match: ["/admin/get-started"] },
    { href: "/admin/orders", label: "Orders", icon: "orders", badge: dashboard.ordersToday || undefined },
    { href: "/admin/products", label: "Products", icon: "products" },
    { href: "/admin/dispatch", label: "Dispatch", icon: "dispatch", badge: "new" },
    { href: "/admin/customers", label: "Customers", icon: "customers" },
    { href: "/admin/whatsapp", label: "WhatsApp", icon: "whatsapp" },
    { href: `${appUrl("social")}/dashboard`, label: "Social Sync", icon: "social" },
    { href: "/admin/storefront", label: "Storefront", icon: "storefront" },
    { href: "/admin/settings/store", label: "Settings", icon: "settings", match: ["/admin/settings"] },
  ];

  const sidebarProps = {
    store: { name: tenant.name, host: tenant.host },
    items: nav,
    plan: { name: tenant.plan.name, used: tenant.plan.ordersUsed, limit: tenant.plan.ordersLimit, unit: "orders this month" },
    storeSwitcher: <AdminStoreSwitcher stores={stores} activeId={tenant.id} />,
    account: <AccountMenu user={{ name: user.name, email: user.email }} />,
  };

  return (
    <div className="flex min-h-dvh bg-paper">
      <a
        href="#main"
        className="sr-only z-50 rounded-pill bg-brand px-4 py-2 font-semibold text-brand-fg focus:not-sr-only focus:fixed focus:start-4 focus:top-4"
      >
        Skip to content
      </a>
      <div className="sticky top-0 hidden h-dvh lg:block">
        <Suspense fallback={<Sidebar {...sidebarProps} />}>
          <NavSidebar {...sidebarProps} />
        </Suspense>
      </div>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 border-b border-line bg-card">
          <div className="flex h-[72px] items-center justify-between gap-3 px-5 lg:justify-end lg:px-8">
            <Logo onDark={false} className="lg:hidden" />
            <ThemeToggle />
          </div>
          <nav aria-label="Main" className="overflow-x-auto px-5 pb-3 lg:hidden">
            <ul className="flex gap-1.5">
              {nav.map((n) => (
                <li key={n.href}>
                  <Link
                    href={n.href}
                    className="block rounded-[10px] bg-paper px-3 py-1.5 text-sm whitespace-nowrap text-ink/85 transition hover:bg-brand-soft"
                  >
                    {n.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </header>

        <main id="main" className="mx-auto w-full max-w-[1600px] px-5 py-8 lg:px-8 lg:pt-8 lg:pb-10">
          <PageTransition>{children}</PageTransition>
        </main>
      </div>
    </div>
  );
}
