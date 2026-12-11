import type { CourierId } from "@crackastore/couriers";

export function ledgerTotals(
  batches: Array<{ expected: number; collected: number; remitted: number; parcels: number; courier: CourierId }>,
  short: number,
) {
  const expected = batches.reduce((s, b) => s + b.expected, 0);
  const collected = batches.reduce((s, b) => s + b.collected, 0);
  const remitted = batches.reduce((s, b) => s + b.remitted, 0);
  return {
    expected,
    remitted,
    short,
    heldByCouriers: collected - remitted,
    withCustomers: Math.max(0, expected - collected - short),
    parcels: batches.reduce((s, b) => s + b.parcels, 0),
    courierCount: new Set(batches.map((b) => b.courier)).size,
  };
}
