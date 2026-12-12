import { appUrl } from "@crackastore/auth/urls";
import { Logo, NavSidebar, Sidebar, type NavItem } from "@crackastore/ui";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { AccountMenu } from "@/components/admin/account-menu";
import { AdminStoreSwitcher } from "@/components/admin/store-switcher";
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
      <div className="hidden h-dvh w-62 shrink-0 bg-ink lg:block" />
      <div className="flex-1 px-10 py-9">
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
          <Logo />
          <nav aria-label="Main" className="-mx-5 mt-3 overflow-x-auto px-5">
            <ul className="flex gap-1.5">
              {nav.map((n) => (
                <li key={n.href}>
                  <Link href={n.href} className="block rounded-pill bg-ink-2 px-3 py-1.5 text-sm whitespace-nowrap text-paper/85">
                    {n.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <main id="main" className="mx-auto w-full max-w-[96rem] px-5 py-8 lg:px-10 lg:py-9">
          {children}
        </main>
      </div>
    </div>
  );
}
