/** Delivery fee after the free-delivery rule. Money is integer paisa. */
export function deliveryFor(
  subtotal: number,
  delivery: { fee: number; freeOver: number },
): number {
  if (subtotal === 0) return 0;
  return delivery.freeOver > 0 && subtotal >= delivery.freeOver ? 0 : delivery.fee;
}
