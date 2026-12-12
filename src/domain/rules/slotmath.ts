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
import { spinPrice } from './economy';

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
  /**
   * Three categories, one reward is offered for each. They follow the reels: card n comes from
   * reel n, so the player can see where every card came from.
   */
  categories: [CategoryId, CategoryId, CategoryId];
  /** Reels that are part of the winning combination (all false for no match). */
  matched?: [boolean, boolean, boolean];
  /** What a wild crown turned into (pair / jackpot with crowns). */
  wildAs?: CategoryId;
}

export type Reels = [SymbolId, SymbolId, SymbolId];

/** Rolls three reels. `weights` can be tweaked (e.g. more stars on the first visit). */
export function spinReels(rng: Rng, weights: SymbolWeights = DEFAULT_WEIGHTS, keep?: Reels | null, held?: readonly boolean[]): Reels {
  const roll = (): SymbolId => rng.weighted(SYMBOLS, (s) => weights[s]);
  // Always roll all three so the RNG stream does not depend on which reels are held.
  const fresh: Reels = [roll(), roll(), roll()];
  if (!keep || !held) return fresh;
  return [held[0] ? keep[0] : fresh[0], held[1] ? keep[1] : fresh[1], held[2] ? keep[2] : fresh[2]];
}

const isCategory = (s: SymbolId): s is CategoryId => s !== 'crown';

/**
 * Turns three symbols into a result (crowns are wild cards). The categories are positional:
 * a crown takes the symbol it completes, every other reel keeps its own symbol.
 */
export function evaluateSpin(symbols: Reels, rng: Rng): SpinResult {
  const crowns = symbols.filter((s) => s === 'crown').length;
  const normal = symbols.filter(isCategory);
  const isCrown = symbols.map((s) => s === 'crown') as [boolean, boolean, boolean];
  const as = (wild: CategoryId): [CategoryId, CategoryId, CategoryId] =>
    symbols.map((s) => (s === 'crown' ? wild : s)) as [CategoryId, CategoryId, CategoryId];

  if (crowns === 3) {
    const [a, b, c] = rng.shuffle(CATEGORIES);
    return { kind: 'alicorn', tier: 4, categories: [a!, b!, c!], matched: [true, true, true] };
  }
  if (crowns === 2) {
    const x = normal[0]!;
    return { kind: 'jackpot', tier: 3, categories: [x, x, x], matched: [true, true, true], wildAs: x };
  }
  if (crowns === 1) {
    const [a, b] = [normal[0]!, normal[1]!];
    if (a === b) return { kind: 'jackpot', tier: 3, categories: [a, a, a], matched: [true, true, true], wildAs: a };
    // the crown pairs up with one of the two other symbols
    const wild = rng.pick([a, b]);
    const matched = symbols.map((s, i) => isCrown[i]! || s === wild) as [boolean, boolean, boolean];
    return { kind: 'pair', tier: 2, categories: as(wild), matched, wildAs: wild };
  }

  const [a, b, c] = symbols as [CategoryId, CategoryId, CategoryId];
  if (a === b && b === c) return { kind: 'jackpot', tier: 3, categories: [a, a, a], matched: [true, true, true] };
  if (a === b) return { kind: 'pair', tier: 2, categories: [a, b, c], matched: [true, true, false] };
  if (a === c) return { kind: 'pair', tier: 2, categories: [a, b, c], matched: [true, false, true] };
  if (b === c) return { kind: 'pair', tier: 2, categories: [a, b, c], matched: [false, true, true] };
  return { kind: 'mixed', tier: 1, categories: [a, b, c], matched: [false, false, false] };
}

/** Price of the next casino spin: the first is free, then the price grows with every spin bought in the same visit. */
export function spinCost(spinsDone: number, floor = 1): number {
  return spinsDone <= 0 ? 0 : spinPrice(floor, spinsDone - 1);
}

/** Extra price per held reel on a re-spin. */
export const HOLD_FEE = 15;
/** At most this many reels may be held (holding all three would make a spin pointless). */
export const MAX_HELD = 2;

export const RESULT_TITLES: Readonly<Record<SpinKind, string>> = {
  mixed: 'NO MATCH',
  pair: 'PAIR!',
  jackpot: 'JACKPOT!!!',
  alicorn: 'ALICORN JACKPOT!!!',
};
