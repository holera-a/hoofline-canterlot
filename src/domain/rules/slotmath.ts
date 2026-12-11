/**
 * Slot machine maths (pure domain rules). Used by BOTH slot machines:
 *  - the live "Lucky Streak" reels in the HUD (one spin per kill), and
 *  - the casino between floors (permanent upgrades).
 *
 * Symbols double as upgrade categories (except the wild crown):
 *   apple -> vitality   shoe -> damage   rainbow -> speed
 *   gem   -> luck/bits  star -> weapons  crown   -> WILD (Alicorn)
 */
import type { Rng } from '../math/rng';

export type CategoryId = 'apple' | 'shoe' | 'rainbow' | 'gem' | 'star';
export type SymbolId = CategoryId | 'crown';
export type SpinKind = 'mixed' | 'pair' | 'jackpot' | 'alicorn';

export const CATEGORIES: readonly CategoryId[] = ['apple', 'shoe', 'rainbow', 'gem', 'star'];
export const SYMBOLS: readonly SymbolId[] = [...CATEGORIES, 'crown'];

export type SymbolWeights = Readonly<Record<SymbolId, number>>;
export const DEFAULT_WEIGHTS: SymbolWeights = { apple: 22, shoe: 22, rainbow: 18, gem: 18, star: 14, crown: 6 };

export interface SpinResult {
  kind: SpinKind;
  /** 1..4 - strength of the reward. */
  tier: number;
  /** Three categories, one reward is offered for each. */
  categories: [CategoryId, CategoryId, CategoryId];
}

export type Reels = [SymbolId, SymbolId, SymbolId];

/** Rolls three reels. `weights` can be tweaked (e.g. more stars on the first visit). */
export function spinReels(rng: Rng, weights: SymbolWeights = DEFAULT_WEIGHTS): Reels {
  const roll = (): SymbolId => rng.weighted(SYMBOLS, (s) => weights[s]);
  return [roll(), roll(), roll()];
}

const isCategory = (s: SymbolId): s is CategoryId => s !== 'crown';

/** Turns three symbols into a result (crowns are wild cards). */
export function evaluateSpin(symbols: Reels, rng: Rng): SpinResult {
  const crowns = symbols.filter((s) => s === 'crown').length;
  const normal = symbols.filter(isCategory);

  if (crowns === 3) {
    const [a, b, c] = rng.shuffle(CATEGORIES);
    return { kind: 'alicorn', tier: 4, categories: [a!, b!, c!] };
  }
  if (crowns === 2) {
    const x = normal[0]!;
    return { kind: 'jackpot', tier: 3, categories: [x, x, x] };
  }
  if (crowns === 1) {
    const [a, b] = [normal[0]!, normal[1]!];
    if (a === b) return { kind: 'jackpot', tier: 3, categories: [a, a, a] };
    return { kind: 'pair', tier: 2, categories: [a, b, rng.pick([a, b])] };
  }

  const [a, b, c] = symbols as [CategoryId, CategoryId, CategoryId];
  if (a === b && b === c) return { kind: 'jackpot', tier: 3, categories: [a, a, a] };
  if (a === b) return { kind: 'pair', tier: 2, categories: [a, a, c] };
  if (a === c) return { kind: 'pair', tier: 2, categories: [a, a, b] };
  if (b === c) return { kind: 'pair', tier: 2, categories: [b, b, a] };
  return { kind: 'mixed', tier: 1, categories: [a, b, c] };
}

/** Price of a casino spin: the first is free, then 15, 24, 38, 61 ... bits. */
export function spinCost(spinsDone: number): number {
  if (spinsDone <= 0) return 0;
  return Math.round(15 * 1.6 ** (spinsDone - 1));
}

export const RESULT_TITLES: Readonly<Record<SpinKind, string>> = {
  mixed: 'NO MATCH',
  pair: 'PAIR!',
  jackpot: 'JACKPOT!!!',
  alicorn: 'ALICORN JACKPOT!!!',
};
