"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { appUrl } from "@crackastore/auth/urls";
import { Logo, NavSidebar, type NavItem } from "@crackastore/ui";
import { LogOut } from "lucide-react";
import { signOut } from "@/lib/auth-client";

const NAV: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: "today", exact: true },
  { href: "/brand", label: "Brand intelligence", icon: "brand" },
  { href: "/posts", label: "Posts & history", icon: "posts" },
  { href: "/studio", label: "AI Studio", icon: "studio" },
  { href: "/products", label: "Products", icon: "products" },
  { href: "/planner", label: "Planner", icon: "planner" },
  { href: "/settings", label: "Settings", icon: "settings" },
];

function AccountBlock({ user }: { user: { name: string; email: string } }) {
  return (
    <div className="flex items-center gap-2 px-1 text-sm">
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-paper">{user.name}</span>
        <span className="block truncate text-xs text-paper/50">{user.email}</span>
      </span>
      <button
        type="button"
        aria-label="Sign out"
        title="Sign out"
        onClick={async () => {
          await signOut();
          window.location.href = `${appUrl("platform")}/login`;
        }}
        className="inline-flex size-8 items-center justify-center rounded-full text-paper/60 hover:bg-ink-2 hover:text-paper"
      >
        <LogOut aria-hidden className="size-4" />
      </button>
    </div>
  );
}

export function AppShell({
  user,
  storeName,
  storeHost,
  children,
}: {
  user: { name: string; email: string };
  storeName: string;
  storeHost: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [onboardingChecked, setOnboardingChecked] = useState(false);

  useEffect(() => {
    if (onboardingChecked) return;
    fetch("/api/user/onboarding-status")
      .then((res) => (res.ok ? res.json() : { completed: true }))
      .then((data) => {
        if (!data.completed) {
          router.push("/onboarding");
        } else {
          setOnboardingChecked(true);
        }
      })
      .catch(() => setOnboardingChecked(true));
  }, [router, onboardingChecked]);

  if (!onboardingChecked) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-paper text-mute" aria-busy>
        Loading…
      </div>
    );
  }

  const sidebarProps = {
    store: { name: storeName, host: storeHost },
    items: NAV,
    sectionLabel: "Social Sync",
    homeHref: "/dashboard",
    account: (
      <div className="flex flex-col gap-3">
        <a
          href={`${appUrl("platform")}/admin`}
          className="px-1 text-xs text-paper/60 underline-offset-2 hover:text-gold hover:underline"
        >
          Back to store admin
        </a>
        <AccountBlock user={user} />
      </div>
    ),
  };

  return (
    <div className="flex min-h-dvh bg-paper text-ink">
      <a
        href="#main"
        className="sr-only z-50 rounded-pill bg-gold px-4 py-2 font-semibold text-ink focus:not-sr-only focus:fixed focus:start-4 focus:top-4"
      >
        Skip to content
      </a>
      <div className="sticky top-0 hidden h-dvh lg:block">
        <NavSidebar {...sidebarProps} />
      </div>
      <div className="min-w-0 flex-1">
        <div data-surface="dark" className="bg-ink px-5 pt-4 pb-3 text-paper lg:hidden">
          <Logo />
          <nav aria-label="Main" className="-mx-5 mt-3 overflow-x-auto px-5">
            <ul className="flex gap-1.5">
              {NAV.map((n) => {
                const active = pathname === n.href || pathname.startsWith(`${n.href}/`);
                return (
                  <li key={n.href}>
                    <Link
                      href={n.href}
                      aria-current={active ? "page" : undefined}
                      className="block rounded-pill bg-ink-2 px-3 py-1.5 text-sm whitespace-nowrap text-paper/85"
                    >
                      {n.label}
                    </Link>
                  </li>
                );
              })}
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
