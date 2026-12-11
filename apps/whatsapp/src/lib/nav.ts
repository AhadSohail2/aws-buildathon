import type { NavItemKey } from "@crackastore/shared";

export type NavItem = {
  key: NavItemKey;
  label: string;
  href: string;
};

export const NAV_ITEMS: NavItem[] = [
  { key: "dashboard", label: "Dashboard", href: "/" },
  { key: "orders", label: "Orders", href: "/orders" },
  { key: "products", label: "Products", href: "/products" },
  { key: "dispatch", label: "Dispatch", href: "/dispatch" },
  { key: "tracking", label: "Tracking", href: "/tracking" },
  { key: "customers", label: "Customers", href: "/customers" },
  { key: "whatsapp", label: "WhatsApp", href: "/whatsapp" },
  { key: "settings", label: "Settings", href: "/settings" },
];
