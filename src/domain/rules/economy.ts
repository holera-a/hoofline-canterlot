/**
 * Money rules. Bits are scarce on purpose: the Cashier's Cage lets you keep spinning for as long as you can
 * pay, so every bit has to matter.
 */

/** Share of the listed enemy / mode payouts that really drops as coins. */
export const ECONOMY_SCALE = 0.5;

/** Every paid spin within one casino visit costs this much more than the previous one. */
export const SPIN_PRICE_GROWTH = 1.3;

/**
 * Price of a paid casino spin. The base grows with the floor (1-based); inside one visit every further spin
 * (re-spin or extra prize) is `SPIN_PRICE_GROWTH` times dearer than the last, so you cannot grind prizes forever.
 * `paidBefore` = paid spins already bought in this visit.
 */
export const spinPrice = (floor: number, paidBefore = 0): number =>
  Math.round((20 + 8 * Math.max(1, floor)) * SPIN_PRICE_GROWTH ** Math.max(0, paidBefore));

/** Applies `ECONOMY_SCALE`, rounding randomly so that small payouts shrink on average, not to nothing. */
export function scaleBits(total: number, roll: number): number {
  if (total <= 0) return 0;
  const exact = total * ECONOMY_SCALE;
  const whole = Math.floor(exact);
  return whole + (roll < exact - whole ? 1 : 0);
}
