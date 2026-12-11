import type { Prisma } from "@crackastore/db";
import type { CourierId } from "@crackastore/couriers";
import { normalisePkMobile } from "../phone";
import type { DateRange, OrderFilter, OrderStage, OrderView } from "../types";
import { VIEW_STAGES } from "./stages";

const COURIERS: CourierId[] = ["postex", "tcs", "leopards", "trax"];

/** Prisma condition for one merchant-facing stage. */
export function stageWhere(stage: OrderStage): Prisma.OrderWhereInput {
  if (stage === "to_confirm") {
    return {
      status: "pending",
      packed: false,
      confirmationStatus: { notIn: ["confirmed", "no_reply"] },
    };
  }
  if (stage === "confirmed") {
    return { status: "pending", packed: false, confirmationStatus: "confirmed" };
  }
  if (stage === "no_reply") {
    return { status: "pending", packed: false, confirmationStatus: "no_reply" };
  }
  if (stage === "packed") return { status: "pending", packed: true };
  return { status: stage };
}

export function viewWhere(view: OrderView): Prisma.OrderWhereInput {
  if (view === "all") return {};
  return { OR: VIEW_STAGES[view].map(stageWhere) };
}

/** Start of the range in Pakistan time (UTC+5), or null for "any time". */
export function rangeStart(range: DateRange, now = new Date()): Date | null {
  if (range === "all") return null;
  const pk = new Date(now.getTime() + 5 * 3600_000);
  pk.setUTCHours(0, 0, 0, 0);
  const today = new Date(pk.getTime() - 5 * 3600_000);
  const days = range === "today" ? 0 : range === "7d" ? 6 : 29;
  return new Date(today.getTime() - days * 86_400_000);
}

/** Free-text search across the fields a merchant would type. */
export function searchWhere(raw: string): Prisma.OrderWhereInput | null {
  const q = raw.trim().slice(0, 100);
  if (!q) return null;
  const or: Prisma.OrderWhereInput[] = [
    { customerName: { contains: q, mode: "insensitive" } },
    { customerCity: { contains: q, mode: "insensitive" } },
    { customerAddress: { contains: q, mode: "insensitive" } },
    { trackingNo: { contains: q, mode: "insensitive" } },
  ];
  const number = Number(q.replace(/^#/, ""));
  if (Number.isInteger(number) && number > 0 && number < 2_147_483_647) or.push({ number });
  const phone = normalisePkMobile(q);
  if (phone) or.push({ customerPhone: phone });
  else if (/^[\d\s+-]{4,}$/.test(q)) {
    const digits = q.replace(/\D/g, "");
    or.push({
      customerPhone: {
        contains: digits.length > 7 ? `${digits.slice(-10, -7)} ${digits.slice(-7)}` : digits,
      },
    });
  }
  return { OR: or };
}

/** Full Prisma condition for a list filter (tenant scoping comes from RLS). */
export function orderWhere(filter: OrderFilter = {}, now = new Date()): Prisma.OrderWhereInput {
  const and: Prisma.OrderWhereInput[] = [];
  if (filter.status) and.push(stageWhere(filter.status));
  else if (filter.view && filter.view !== "all") and.push(viewWhere(filter.view));
  if (filter.q) {
    const s = searchWhere(filter.q);
    if (s) and.push(s);
  }
  if (filter.courier && COURIERS.includes(filter.courier)) and.push({ courier: filter.courier });
  if (filter.labelId) and.push({ labels: { some: { labelId: filter.labelId } } });
  if (filter.range) {
    const start = rangeStart(filter.range, now);
    if (start) and.push({ placedAt: { gte: start } });
  }
  return and.length ? { AND: and } : {};
}
