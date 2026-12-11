/**
 * The run plan: which levels make up a run, how big they are and how hard.
 *
 * FULL mode is the real game (each level takes several minutes).
 * QUICK mode shrinks every level (rooms, enemies, rounds) so that a whole run
 * can be shown in a few minutes - the code path is exactly the same.
 */
import type { Rng } from '../math/rng';
import type { EnemyId, RegularEnemyId } from './enemies';
import type { ThemeId } from './floors';

/** `home`: Lucky's cottage between floors (walk around, answer the door). */
export type LevelKind = 'clear' | 'gallery' | 'roulette' | 'boss' | 'home';
export type RunMode = 'full' | 'quick';

export const RUN_LENGTH = 5;
const QUICK_SCALE = 0.35;

export interface LevelSpec {
  /** 1-based position in the run (grows past 5 in endless mode). */
  readonly index: number;
  readonly kind: LevelKind;
  readonly theme: ThemeId;
  readonly name: string;
  readonly tagline: string;
  /** Building footprint in world units. */
  readonly width: number;
  readonly height: number;
  /** Clear levels: number of rooms and wings (groups of rooms behind VIP doors). */
  readonly rooms: number;
  readonly wings: number;
  /** Clear levels: total enemy "cost points" spread over the rooms. */
  readonly budget: number;
  /** Clear levels: relative frequency of each regular enemy. */
  readonly mix: Readonly<Record<RegularEnemyId, number>>;
  /** Gallery: number of rounds; roulette: number of spins. */
  readonly rounds: number;
  /** Multiplier for enemy health in this level (endless mode makes it grow). */
  readonly difficulty: number;
  /** Floor boss that appears when the building is cleared (null = none). */
  readonly boss: EnemyId | null;
  /** QUICK run: shorter floors and weaker bosses. */
  readonly quick: boolean;
}

const mix = (partial: Partial<Record<RegularEnemyId, number>>): Record<RegularEnemyId, number> => ({
  drone: 0, mage: 0, wolf: 0, bomber: 0, guard: 0, ursa: 0, sniper: 0, windigo: 0, medic: 0, ...partial,
});

const BASE: ReadonlyArray<Omit<LevelSpec, 'index' | 'difficulty' | 'kind' | 'theme' | 'name' | 'tagline' | 'boss' | 'quick'> & {
  boss?: EnemyId;
  kind: LevelKind; theme: ThemeId; name: string; tagline: string;
}> = [
  {
    kind: 'clear', theme: 'lobby', name: 'Canterlot Lobby',
    tagline: 'Welcome, high roller. Please check your hooves at the door.',
    width: 82, height: 52, rooms: 10, wings: 3, budget: 46, boss: 'pitBoss', mix: mix({ drone: 6, mage: 2, medic: 1 }), rounds: 0,
  },
  {
    kind: 'clear', theme: 'slotHall', name: 'Slot Hall',
    tagline: 'A thousand machines, one lucky horseshoe.',
    width: 92, height: 58, rooms: 12, wings: 3, budget: 82, boss: 'bandit', mix: mix({ drone: 4, mage: 3, wolf: 1, bomber: 2, guard: 1, sniper: 2, medic: 1 }), rounds: 0,
  },
  {
    kind: 'gallery', theme: 'party', name: "Pinkie's Party Room",
    tagline: 'Pop everything that moves! (Not the guests.)',
    width: 58, height: 38, rooms: 1, wings: 1, budget: 0, mix: mix({}), rounds: 3,
  },
  {
    kind: 'clear', theme: 'menagerie', name: "Discord's Menagerie",
    tagline: 'Every beast in Equestria is a guest. None of them paid.',
    width: 104, height: 64, rooms: 14, wings: 4, budget: 136, boss: 'chrysalis', mix: mix({ drone: 3, mage: 3, wolf: 2, bomber: 3, guard: 2, ursa: 1, sniper: 2, windigo: 3, medic: 2 }), rounds: 0,
  },
  {
    kind: 'boss', theme: 'vault', name: "Discord's Vault",
    tagline: 'Chaos. Cheese. Chocolate rain. Place your bets.',
    width: 60, height: 44, rooms: 1, wings: 1, budget: 0, mix: mix({}), rounds: 3,
  },
];

const ROULETTE: (typeof BASE)[number] = {
  kind: 'roulette', theme: 'roulette', name: 'Roulette Pit',
  tagline: 'Red, black or green? The ball decides.',
  width: 46, height: 46, rooms: 1, wings: 1, budget: 0, mix: mix({}), rounds: 12,
};

const scaleInt = (value: number, mode: RunMode, min: number): number =>
  mode === 'quick' ? Math.max(min, Math.round(value * QUICK_SCALE)) : value;

/** Builds the spec of the n-th level of a run (n starts at 1; > 5 = endless mode). */
export function specForLevel(index: number, mode: RunMode, activity: 'gallery' | 'roulette'): LevelSpec {
  const slot = (index - 1) % RUN_LENGTH;
  const lap = Math.floor((index - 1) / RUN_LENGTH);
  const base = slot === 2 && activity === 'roulette' ? ROULETTE : BASE[slot]!;
  const difficulty = 1 + lap * 0.3;
  const quick = mode === 'quick';
  return {
    ...base,
    boss: base.boss ?? null,
    quick,
    index,
    difficulty,
    rooms: quick && base.kind === 'clear' ? Math.max(4, Math.round(base.rooms * 0.45)) : base.rooms,
    wings: quick && base.kind === 'clear' ? Math.max(2, base.wings - 1) : base.wings,
    width: quick && base.kind === 'clear' ? Math.round(base.width * 0.75) : base.width,
    height: quick && base.kind === 'clear' ? Math.round(base.height * 0.8) : base.height,
    budget: Math.round(scaleInt(base.budget, mode, 8) * (1 + lap * 0.35)),
    rounds: base.kind === 'gallery' || base.kind === 'roulette' ? scaleInt(base.rounds, mode, 1) : base.rounds,
  };
}

/** The (random) choice of the activity level for one run. */
export function pickActivity(rng: Rng): 'gallery' | 'roulette' {
  return rng.chance(0.5) ? 'gallery' : 'roulette';
}

/** Enemies used by activity modes, listed for the renderer's model cache. */
export const ACTIVITY_ENEMIES: readonly EnemyId[] = ['pinata', 'goldPinata'];

/** Lucky's cottage between floors: a small apartment with a porch behind the front door. */
export function homeSpec(index: number): LevelSpec {
  return {
    kind: 'home', theme: 'home', name: "Lucky's cottage", tagline: 'Home, sweet home.', index,
    width: 34, height: 22, rooms: 2, wings: 1, budget: 0, mix: mix({}), rounds: 0, difficulty: 1, boss: null, quick: false,
  };
}
