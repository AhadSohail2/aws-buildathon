"use client";

import {
  Brain,
  Calendar,
  ChevronsUpDown,
  ClipboardCheck,
  Factory,
  FileText,
  House,
  KeyRound,
  LayoutGrid,
  MessageCircle,
  Package,
  Share2,
  Palette,
  Settings,
  ShoppingBag,
  Sparkles,
  Truck,
  Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentType, ReactNode, SVGProps } from "react";
import { cx } from "../lib/cx";
import { Avatar, Logo } from "./Brand";
import { Meter } from "./Meter";
import { Badge } from "./Pill";

type NavGlyph = ComponentType<SVGProps<SVGSVGElement>>;

/** Icons are referenced by name so a server layout can pass plain data. */
export const NAV_ICONS = {
  today: House,
  orders: ShoppingBag,
  products: Package,
  dispatch: Truck,
  customers: Users,
  storefront: Palette,
  settings: Settings,
  /** Supply Chain app. */
  suppliers: Factory,
  quotes: FileText,
  approvals: ClipboardCheck,
  keys: KeyRound,
  whatsapp: MessageCircle,
  social: Share2,
  brand: Brain,
  posts: LayoutGrid,
  studio: Sparkles,
  planner: Calendar,
} satisfies Record<string, NavGlyph>;

export type NavIcon = keyof typeof NAV_ICONS;

export interface NavItem {
  href: string;
  label: string;
  icon: NavIcon;
  /** Count badge, or "new". */
  badge?: number | "new";
  /** Treat only an exact path match as active (e.g. /admin). */
  exact?: boolean;
  /** Other path prefixes that also highlight this item. */
  match?: string[];
}

export interface SidebarProps {
  store: { name: string; host: string };
  items: NavItem[];
  sectionLabel?: string;
  plan?: { name: string; used: number; limit: number; unit: string };
  /** Override the active item (defaults to matching `pathname`). */
  activeHref?: string;
  /** Current path; NavSidebar fills this from the router. */
  pathname?: string;
  /** Replaces the static store card at the top, e.g. a <StoreSwitcher>. */
  storeSwitcher?: ReactNode;
  /** Account controls (signed-in user, sign out), above the plan meter. */
  account?: ReactNode;
  /** Optional slot above the account row (e.g. theme toggle). */
  footerExtra?: ReactNode;
  className?: string;
  /** Where the logo links (default /admin, the platform admin). */
  homeHref?: string;
}

function isActive(pathname: string, item: NavItem) {
  const under = (href: string) => pathname === href || pathname.startsWith(href + "/");
  if (item.match?.some(under)) return true;
  if (item.exact) return pathname === item.href;
  return under(item.href);
}

/** Sidebar that highlights the current route. Wrap in <Suspense> on dynamic routes. */
export function NavSidebar(props: Omit<SidebarProps, "pathname">) {
  const pathname = usePathname() ?? "";
  return <Sidebar {...props} pathname={pathname} />;
}

export function Sidebar({
  store,
  items,
  sectionLabel = "Workspace",
  plan,
  activeHref,
  pathname = "",
  storeSwitcher,
  account,
  footerExtra,
  className,
  homeHref = "/admin",
}: SidebarProps) {
  return (
    <aside
      className={cx(
        "flex h-full w-[252px] shrink-0 flex-col border-e border-line bg-card px-[17px] pt-7 pb-6 text-ink",
        className,
      )}
    >
      <Link href={homeHref} className="self-start rounded-segment px-1.5" aria-label="CrackAStore home">
        <Logo onDark={false} />
      </Link>

      {storeSwitcher ? (
        <div className="mt-6">{storeSwitcher}</div>
      ) : (
        <div className="mt-6 flex items-center gap-3 rounded-row bg-paper p-3">
          <Avatar tone="brand">{store.name.charAt(0).toUpperCase()}</Avatar>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-base font-medium">{store.name}</span>
            <span className="block truncate font-mono text-2xs text-mute">{store.host}</span>
          </span>
          <ChevronsUpDown aria-hidden className="size-4 shrink-0 stroke-[1.75] text-mute" />
        </div>
      )}

      <nav aria-label="Main" className="mt-8">
        <p className="px-1.5 text-2xs font-bold tracking-label text-mute uppercase">{sectionLabel}</p>
        <ul className="mt-2 flex flex-col gap-1">
          {items.map((item) => {
            const Icon = NAV_ICONS[item.icon] ?? Package;
            const active = activeHref ? activeHref === item.href : isActive(pathname, item);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cx(
                    "flex h-10 items-center gap-3 rounded-[10px] px-3 text-base font-medium transition duration-200",
                    active
                      ? "bg-brand font-semibold text-brand-fg"
                      : "text-ink/80 hover:bg-brand-soft hover:text-ink",
                  )}
                >
                  <Icon
                    aria-hidden
                    className={cx("size-4.5 stroke-[1.75]", active ? "text-brand-fg" : "text-mute")}
                  />
                  <span className="flex-1">{item.label}</span>
                  {item.badge === "new" ? (
                    <Badge tone="new">NEW</Badge>
                  ) : item.badge !== undefined ? (
                    <Badge>
                      {item.badge}
                      <span className="sr-only"> pending</span>
                    </Badge>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="mt-auto flex flex-col gap-3 pt-6">
        {footerExtra}
        {account}
        {plan ? (
          <div className="rounded-row bg-brand p-4 text-brand-fg">
            <p className="text-sm font-semibold">{plan.name}</p>
            <Meter
              className="mt-3"
              value={plan.used}
              max={plan.limit}
              tone="gold"
              onDark
              label={`${plan.name} usage`}
              valueText={`${plan.used} of ${plan.limit} ${plan.unit}`}
            />
            <p className="mt-2 text-2xs text-brand-fg/75">
              {plan.used} of {plan.limit} {plan.unit}
            </p>
          </div>
        ) : null}
      </div>
    </aside>
  );
}
