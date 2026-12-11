/**
 * Enemy definitions (data only). The `ai` field selects which behaviour
 * strategy (src/application/ai) controls the enemy.
 */
export type EnemyId =
  | 'drone' | 'mage' | 'wolf' | 'bomber' | 'guard' | 'ursa' | 'sniper' | 'windigo' | 'medic' | 'pinata' | 'goldPinata' | 'discord'
  /** Floor bosses (one per building floor) and Chrysalis' mirror images. */
  | 'pitBoss' | 'bandit' | 'chrysalis' | 'decoy'
  /** Not an enemy: Postmare Parcel at the front door of Lucky's cottage. */
  | 'postmare';

export type EnemyAiConfig =
  | { kind: 'rush' }
  | { kind: 'shoot'; keepMin: number; keepMax: number; fireEvery: number; burst: number; bulletSpeed: number }
  | { kind: 'charge'; chargeSpeed: number; windup: number; chargeTime: number; rest: number }
  | { kind: 'guard'; /** Fraction of ranged damage that gets through the shield from the front. */ block: number }
  | { kind: 'snipe'; keepMin: number; keepMax: number; aim: number; cooldown: number; bulletSpeed: number }
  | { kind: 'blink'; every: number; range: number }
  | { kind: 'medic'; keep: number; every: number; range: number; heal: number }
  | { kind: 'slam'; trigger: number; windup: number; radius: number; rest: number }
  | { kind: 'bomb'; trigger: number; fuse: number; radius: number }
  | { kind: 'boss' }
  /** A floor boss: special attacks chosen by `MiniBossBehavior` from the enemy id. */
  | { kind: 'miniboss' }
  /** A friendly character: stands still and looks at the player. */
  | { kind: 'npc' }
  | { kind: 'wander'; speed: number };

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
    id: 'drone', name: 'Changeling Drone', hp: 2, speed: 6.8, radius: 0.55, cost: 1,
    bits: [1, 2], score: 100, touchDamage: 1, ai: { kind: 'rush' },
  },
  mage: {
    id: 'mage', name: 'Changeling Mage', hp: 3, speed: 4.6, radius: 0.6, cost: 2,
    bits: [2, 4], score: 200, touchDamage: 1,
    ai: { kind: 'shoot', keepMin: 7, keepMax: 13, fireEvery: 1.35, burst: 4, bulletSpeed: 18 },
  },
  wolf: {
    id: 'wolf', name: 'Timberwolf', hp: 6, speed: 5.9, radius: 0.8, cost: 3,
    bits: [3, 6], score: 350, touchDamage: 1,
    ai: { kind: 'charge', chargeSpeed: 19, windup: 0.42, chargeTime: 0.7, rest: 0.7 },
  },
  guard: {
    id: 'guard', name: 'Corrupted Royal Guard', hp: 9, speed: 4.7, radius: 0.8, cost: 4,
    bits: [4, 7], score: 400, touchDamage: 1, ai: { kind: 'guard', block: 0.15 },
  },
  sniper: {
    id: 'sniper', name: 'Changeling Sniper', hp: 3, speed: 3.8, radius: 0.62, cost: 4, bits: [3, 5], score: 300, touchDamage: 1,
    ai: { kind: 'snipe', keepMin: 10, keepMax: 19, aim: 0.95, cooldown: 2.4, bulletSpeed: 52 },
  },
  windigo: {
    id: 'windigo', name: 'Windigo', hp: 5, speed: 6.6, radius: 0.7, cost: 4, bits: [3, 6], score: 400, touchDamage: 1,
    ai: { kind: 'blink', every: 2.6, range: 4.6 },
  },
  medic: {
    id: 'medic', name: 'Changeling Medic', hp: 4, speed: 4.6, radius: 0.66, cost: 3, bits: [2, 4], score: 250, touchDamage: 1,
    ai: { kind: 'medic', keep: 9, every: 2.4, range: 8, heal: 2 },
  },
  ursa: {
    id: 'ursa', name: 'Ursa Minor', hp: 20, speed: 3.6, radius: 1.15, cost: 7,
    bits: [9, 14], score: 750, touchDamage: 1, ai: { kind: 'slam', trigger: 3.6, windup: 0.95, radius: 3.8, rest: 1.3 },
  },
  bomber: {
    id: 'bomber', name: 'Parasprite Bomber', hp: 1, speed: 7.4, radius: 0.5, cost: 2,
    bits: [2, 3], score: 150, touchDamage: 0, ai: { kind: 'bomb', trigger: 3.2, fuse: 0.95, radius: 3.4 },
  },
  pinata: {
    id: 'pinata', name: 'Party Pinata', hp: 1, speed: 4, radius: 0.65, cost: 0,
    // piñatas come in endless waves: each one is worth little, or the party room prints money
    bits: [0, 1], score: 50, touchDamage: 0, ai: { kind: 'wander', speed: 4 },
  },
  goldPinata: {
    id: 'goldPinata', name: 'Golden Pinata', hp: 2, speed: 8, radius: 0.6, cost: 0,
    bits: [3, 5], score: 300, touchDamage: 0, ai: { kind: 'wander', speed: 8 },
  },
  pitBoss: {
    id: 'pitBoss', name: 'Brass Knuckles, the Pit Boss', hp: 105, speed: 4.4, radius: 1.15, cost: 0,
    bits: [40, 40], score: 2500, touchDamage: 1, ai: { kind: 'miniboss' },
  },
  bandit: {
    id: 'bandit', name: 'The One-Armed Bandit', hp: 150, speed: 3.4, radius: 1.15, cost: 0,
    bits: [60, 60], score: 3500, touchDamage: 1, ai: { kind: 'miniboss' },
  },
  chrysalis: {
    id: 'chrysalis', name: 'Queen Chrysalis', hp: 190, speed: 4.6, radius: 1.1, cost: 0,
    bits: [80, 80], score: 4500, touchDamage: 1, ai: { kind: 'miniboss' },
  },
  decoy: {
    id: 'decoy', name: 'Mirror Image', hp: 3, speed: 4.6, radius: 1.1, cost: 0, bits: [0, 0], score: 50, touchDamage: 1,
    ai: { kind: 'shoot', keepMin: 6, keepMax: 12, fireEvery: 1.6, burst: 2, bulletSpeed: 15 },
  },
  postmare: {
    id: 'postmare', name: 'Postmare Parcel', hp: 99999, speed: 0, radius: 0.6, cost: 0, bits: [0, 0], score: 0, touchDamage: 0,
    ai: { kind: 'npc' },
  },
  discord: {
    id: 'discord', name: 'Discord, Spirit of Chaos', hp: 460, speed: 3.5, radius: 1.5, cost: 0,
    bits: [40, 40], score: 5000, touchDamage: 1, ai: { kind: 'boss' },
  },
};

/** Enemies that appear in ordinary rooms, in the order the generator tries them. */
export const REGULAR_ENEMIES = ['drone', 'mage', 'wolf', 'bomber', 'guard', 'ursa', 'sniper', 'windigo', 'medic'] as const;
export type RegularEnemyId = (typeof REGULAR_ENEMIES)[number];

/** Share of a kind that starts on a patrol route instead of standing guard. Mages and snipers hold their posts. */
export const PATROL_CHANCE: Readonly<Record<RegularEnemyId, number>> = {
  drone: 0.8, mage: 0.4, wolf: 0.7, bomber: 0.7, guard: 0.85, ursa: 0.5, sniper: 0.15, windigo: 0.8, medic: 0.5,
};
