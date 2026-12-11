import type { CustomerSort, CustomerView } from "../data/types";

export const CUSTOMERS_PER_PAGE = 50;

export const CUSTOMER_VIEWS: Array<{ id: CustomerView; label: string }> = [
  { id: "all", label: "All" },
  { id: "low", label: "Low risk" },
  { id: "watch", label: "Watch" },
  { id: "high", label: "High return risk" },
  { id: "blocked", label: "Blocked" },
];

export const CUSTOMER_SORTS: Array<{ id: CustomerSort; label: string }> = [
  { id: "recent", label: "Last order" },
  { id: "orders", label: "Most orders" },
  { id: "spent", label: "Most spent" },
  { id: "name", label: "Name A–Z" },
];

export const RISK_META = {
  low: { tone: "green", label: "Low risk" },
  watch: { tone: "gold", label: "Watch" },
  high: { tone: "red", label: "High return risk" },
} as const;

export interface CustomersQuery {
  view: CustomerView;
  sort: CustomerSort;
  q?: string;
  page: number;
}

type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export function parseCustomersQuery(sp: Params): CustomersQuery {
  const view = one(sp.view);
  const sort = one(sp.sort);
  const q = one(sp.q)?.trim().slice(0, 100);
  const page = Number(one(sp.page));
  return {
    view: CUSTOMER_VIEWS.some((v) => v.id === view) ? (view as CustomerView) : "all",
    sort: CUSTOMER_SORTS.some((s) => s.id === sort) ? (sort as CustomerSort) : "recent",
    q: q || undefined,
    page: Number.isInteger(page) && page > 1 ? page : 1,
  };
}

export function customersHref(query: CustomersQuery, patch: Partial<CustomersQuery> = {}): string {
  const next = { ...query, ...patch, ...("page" in patch ? {} : { page: 1 }) };
  const p = new URLSearchParams();
  if (next.view !== "all") p.set("view", next.view);
  if (next.q) p.set("q", next.q);
  if (next.sort !== "recent") p.set("sort", next.sort);
  if (next.page > 1) p.set("page", String(next.page));
  const s = p.toString();
  return s ? `/admin/customers?${s}` : "/admin/customers";
}

/** URL key for a customer: the phone's digits ("923001234567"). */
export const customerKey = (phone: string) => phone.replace(/\D/g, "");
