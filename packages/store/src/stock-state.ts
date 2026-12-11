import type { StockState } from "./types";

/** Pure (no database), so browser code can import it via @crackastore/store/stock-state. */
export function stockState(p: { stock: number; lowStockAt: number }): StockState {
  if (p.stock <= 0) return "out";
  return p.stock <= p.lowStockAt ? "low" : "ok";
}
