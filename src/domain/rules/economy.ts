/**
 * Money rules. Bits are scarce on purpose: the Cashier's Cage lets you keep spinning for as long as you can
 * pay, so every bit has to matter.
 */

/** Share of the listed enemy / mode payouts that really drops as coins. */
export const ECONOMY_SCALE = 0.5;

/** Price of one casino spin after the free first one: flat, a little more on every floor (floor is 1-based). */
export const spinPrice = (floor: number): number => 8 + 2 * Math.max(1, floor);

/** Applies `ECONOMY_SCALE`, rounding randomly so that small payouts shrink on average, not to nothing. */
export function scaleBits(total: number, roll: number): number {
  if (total <= 0) return 0;
  const exact = total * ECONOMY_SCALE;
  const whole = Math.floor(exact);
  return whole + (roll < exact - whole ? 1 : 0);
}
