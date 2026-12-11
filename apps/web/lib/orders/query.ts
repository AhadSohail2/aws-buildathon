import type { CourierId } from "@crackastore/ui";
import type { OrderFilter } from "../data/types";
import { isDateRange, isOrderView } from "./status";

export const ORDERS_PER_PAGE = 50;
const COURIERS: CourierId[] = ["postex", "tcs", "leopards", "trax"];

export interface OrdersQuery extends OrderFilter {
  page?: number;
}

type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Read the orders list filters from the URL, dropping anything unknown. */
export function parseOrdersQuery(sp: Params): OrdersQuery {
  const view = one(sp.view);
  const courier = one(sp.courier);
  const range = one(sp.range);
  const label = one(sp.label);
  const q = one(sp.q)?.trim().slice(0, 100);
  const page = Number(one(sp.page));
  return {
    view: isOrderView(view) ? view : "all",
    q: q || undefined,
    courier: COURIERS.includes(courier as CourierId) ? (courier as CourierId) : undefined,
    labelId: label && /^[a-z0-9]{1,40}$/i.test(label) ? label : undefined,
    range: isDateRange(range) ? range : "all",
    page: Number.isInteger(page) && page > 1 ? page : 1,
  };
}

/** /admin/orders URL for a query; defaults are left out so links stay short. */
export function ordersHref(query: OrdersQuery, patch: Partial<OrdersQuery> = {}): string {
  const next = { ...query, ...patch };
  // Changing any filter goes back to page 1.
  if (!("page" in patch)) next.page = 1;
  const p = new URLSearchParams();
  if (next.view && next.view !== "all") p.set("view", next.view);
  if (next.q) p.set("q", next.q);
  if (next.courier) p.set("courier", next.courier);
  if (next.labelId) p.set("label", next.labelId);
  if (next.range && next.range !== "all") p.set("range", next.range);
  if (next.page && next.page > 1) p.set("page", String(next.page));
  const s = p.toString();
  return s ? `/admin/orders?${s}` : "/admin/orders";
}

export const hasFilters = (q: OrdersQuery) => Boolean(q.q || q.courier || q.labelId || (q.range && q.range !== "all"));
