/**
 * Enemy definitions (data only). The `ai` field selects which behaviour
 * strategy (src/application/ai) controls the enemy.
 */
import type { Rng } from '../math/rng';

export type EnemyId = 'drone' | 'mage' | 'wolf' | 'discord';

export type EnemyAiConfig =
  | { kind: 'rush' }
  | { kind: 'shoot'; keepMin: number; keepMax: number; fireEvery: number; burst: number; bulletSpeed: number }
  | { kind: 'charge'; chargeSpeed: number; windup: number; chargeTime: number; rest: number }
  | { kind: 'boss' };

export interface EnemyDef {
  readonly id: EnemyId;
  readonly name: string;
  readonly hp: number;
  readonly speed: number;
  readonly radius: number;
  /** "Budget" cost used by the wave planner. */
  readonly cost: number;
  /** Min/max bits dropped. */
  readonly bits: readonly [number, number];
  readonly score: number;
  readonly touchDamage: number;
  readonly ai: EnemyAiConfig;
}

export const ENEMIES: Readonly<Record<EnemyId, EnemyDef>> = {
  drone: {
    id: 'drone', name: 'Changeling Drone', hp: 1, speed: 6.2, radius: 0.55, cost: 1,
    bits: [1, 2], score: 100, touchDamage: 1, ai: { kind: 'rush' },
  },
  mage: {
    id: 'mage', name: 'Changeling Mage', hp: 2, speed: 4.2, radius: 0.6, cost: 2,
    bits: [2, 4], score: 200, touchDamage: 1,
    ai: { kind: 'shoot', keepMin: 7, keepMax: 12, fireEvery: 2.1, burst: 3, bulletSpeed: 14 },
  },
  wolf: {
    id: 'wolf', name: 'Timberwolf', hp: 4, speed: 5.4, radius: 0.8, cost: 3,
    bits: [3, 6], score: 350, touchDamage: 1,
    ai: { kind: 'charge', chargeSpeed: 17, windup: 0.55, chargeTime: 0.7, rest: 0.9 },
  },
  discord: {
    id: 'discord', name: 'Discord, Spirit of Chaos', hp: 70, speed: 3.5, radius: 1.5, cost: 0,
    bits: [40, 40], score: 5000, touchDamage: 1, ai: { kind: 'boss' },
  },
};

/** What a floor contains: waves of regular enemies and optionally a boss. */
export interface FloorPlan {
  readonly waves: EnemyId[][];
  readonly boss: EnemyId | null;
}

/** A run is 4 floors long; the 4th floor ends with the boss. After that: endless. */
export const RUN_LENGTH = 4;
export const isBossFloor = (floor: number): boolean => floor % RUN_LENGTH === 0;

/** Wave planner: spends a "budget" per wave on enemies, new types unlock gradually. */
export function planFloor(floor: number, rng: Rng): FloorPlan {
  if (isBossFloor(floor)) return { waves: [], boss: 'discord' };

  const waveCount = Math.min(2 + Math.floor(floor / 2), 5);
  const waves: EnemyId[][] = [];
  for (let w = 0; w < waveCount; w++) {
    let budget = 5 + floor * 3 + w * 3;
    const wave: EnemyId[] = [];
    const mageUnlocked = floor >= 2 || w >= 1;
    const wolfUnlocked = floor >= 2 && w >= 1;
    while (budget > 0) {
      const options: EnemyId[] = ['drone', 'drone'];
      if (mageUnlocked && budget >= ENEMIES.mage.cost) options.push('mage');
      if (wolfUnlocked && budget >= ENEMIES.wolf.cost) options.push('wolf');
      const id = rng.pick(options);
      wave.push(id);
      budget -= ENEMIES[id].cost;
    }
    waves.push(wave);
  }
  return { waves, boss: null };
}
