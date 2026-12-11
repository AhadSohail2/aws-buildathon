export function ledgerTotals(
  batches: Array<{ expected: number; collected: number; remitted: number; parcels: number }>,
  short: number,
) {
  const expected = batches.reduce((s, b) => s + b.expected, 0);
  const collected = batches.reduce((s, b) => s + b.collected, 0);
  const remitted = batches.reduce((s, b) => s + b.remitted, 0);
  return {
    expected,
    remitted,
    short,
    cashHeld: collected - remitted,
    withCustomers: Math.max(0, expected - collected - short),
    parcels: batches.reduce((s, b) => s + b.parcels, 0),
  };
}
