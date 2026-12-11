import { withTenant, type Prisma, type Tx } from "@crackastore/db";
import type { StockProduct, StockState } from "./types";

export function stockState(p: { stock: number; lowStockAt: number }): StockState {
  if (p.stock <= 0) return "out";
  return p.stock <= p.lowStockAt ? "low" : "ok";
}

function productSearchWhere(tx: Tx, q?: string, view?: "low" | "out"): Prisma.ProductWhereInput {
  const and: Prisma.ProductWhereInput[] = [];
  if (view === "out") and.push({ stock: { lte: 0 } });
  if (view === "low") {
    and.push({ stock: { gt: 0 } }, { stock: { lte: tx.product.fields.lowStockAt } });
  }
  const query = q?.trim();
  if (query) {
    and.push({
      OR: [
        { name: { contains: query, mode: "insensitive" } },
        { sku: { contains: query, mode: "insensitive" } },
        { barcode: { equals: query } },
        { collection: { contains: query, mode: "insensitive" } },
        { tags: { has: query } },
      ],
    });
  }
  return and.length ? { AND: and } : {};
}

function toStockProduct(p: {
  id: string;
  name: string;
  sku: string;
  stock: number;
  lowStockAt: number;
  status: "draft" | "active";
}): StockProduct {
  return {
    id: p.id,
    name: p.name,
    sku: p.sku,
    stock: p.stock,
    lowStockAt: p.lowStockAt,
    status: p.status,
    state: stockState(p),
  };
}

export async function checkStockTx(tx: Tx, query: string, take = 5): Promise<StockProduct[]> {
  const rows = await tx.product.findMany({
    where: productSearchWhere(tx, query),
    orderBy: [{ stock: "asc" }, { name: "asc" }],
    take: Math.min(Math.max(take, 1), 20),
    select: { id: true, name: true, sku: true, stock: true, lowStockAt: true, status: true },
  });
  return rows.map(toStockProduct);
}

export async function checkStock(
  tenantId: string,
  query: string,
  take = 5,
): Promise<StockProduct[]> {
  return withTenant(tenantId, (tx) => checkStockTx(tx, query, take));
}

export async function listLowStockTx(tx: Tx, take = 10): Promise<StockProduct[]> {
  const rows = await tx.product.findMany({
    where: productSearchWhere(tx, undefined, "low"),
    orderBy: [{ stock: "asc" }, { name: "asc" }],
    take: Math.min(Math.max(take, 1), 20),
    select: { id: true, name: true, sku: true, stock: true, lowStockAt: true, status: true },
  });
  return rows.map(toStockProduct);
}

export async function listLowStock(tenantId: string, take = 10): Promise<StockProduct[]> {
  return withTenant(tenantId, (tx) => listLowStockTx(tx, take));
}
