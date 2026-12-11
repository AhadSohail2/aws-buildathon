/**
 * Subscription plans and their limits. Orders are metered per calendar month
 * and never block a customer's order; products are enforced on create.
 */
export interface Plan {
  name: string;
  /** Monthly price in paisa (billing is manual invoicing to start). */
  price: number;
  products: number;
  ordersPerMonth: number;
  stores: number;
}

export const PLANS: Plan[] = [
  { name: "Starter plan", price: 0, products: 50, ordersPerMonth: 300, stores: 1 },
  { name: "Growth plan", price: 4_999_00, products: 1000, ordersPerMonth: 2000, stores: 2 },
  { name: "Pro plan", price: 14_999_00, products: 10_000, ordersPerMonth: 10_000, stores: 5 },
];

export function planFor(name: string): Plan {
  return PLANS.find((p) => p.name === name) ?? PLANS[0]!;
}

export function productLimitError(plan: Plan, current: number, adding = 1): string | null {
  if (current + adding <= plan.products) return null;
  const left = Math.max(0, plan.products - current);
  return `Your ${plan.name} allows ${plan.products.toLocaleString("en-US")} products (${left} left). Upgrade in Settings → Billing to add more.`;
}
