import type { EnemyId } from '../domain/content/enemies';
import type { FloorTheme } from '../domain/content/floors';
import type { LevelSpec } from '../domain/content/levels';
import type { Enemy } from '../domain/entities/Enemy';
import type { Pickup } from '../domain/entities/Pickup';
import type { Player } from '../domain/entities/Player';
import type { Projectile } from '../domain/entities/Projectile';
import type { Vec2 } from '../domain/math/geometry';
import type { Rng } from '../domain/math/rng';
import type { ComboTracker } from '../domain/rules/scoring';
import type { Reels, SpinKind } from '../domain/rules/slotmath';
import type { Level } from '../domain/world/Level';
import type { PadColor } from './events';
import type { Msg } from '../domain/i18n/msg';

export type LevelPhase = 'intro' | 'fighting' | 'cleared' | 'exited' | 'dead';

/** An enemy that is about to appear (the renderer draws a warning ring). */
export interface PendingSpawn {
  enemy: EnemyId;
  x: number;
  z: number;
  timer: number;
  total: number;
  /** Spawn already alerted (true for everything the modes summon). */
  alerted: boolean;
}

/** A delayed explosion on the floor (chocolate-rain bombs, roulette pads). */
export interface Hazard {
  x: number;
  z: number;
  radius: number;
  timer: number;
  total: number;
  /** Enemy that lit this fuse; killing the enemy defuses it. */
  owner?: number;
}

/** A roulette bet pad. */
export interface BetPad {
  readonly color: PadColor;
  readonly x: number;
  readonly z: number;
  readonly radius: number;
}

/** One line of the HUD objective box. */
export interface Objective {
  /** Translatable label (see domain/i18n). */
  label: Msg;
  current: number;
  target: number;
  /** Seconds remaining of a timed phase (null if untimed). */
  timer: number | null;
}

/** The complete state of ONE level. Systems read and modify it; nobody else owns state. */
export class GameWorld {
  readonly enemies: Enemy[] = [];
  readonly projectiles: Projectile[] = [];
  readonly pickups: Pickup[] = [];
  readonly pendingSpawns: PendingSpawn[] = [];
  readonly hazards: Hazard[] = [];

  phase: LevelPhase = 'intro';
  introTimer = 1.8;
  time = 0;
  kills = 0;
  damageTaken = 0;
  godMode = false;
  /** Home: the front door was answered, the dialogue may start. */
  storyTrigger = false;

  /** Where the player respawns after a buy-in. */
  readonly checkpoint: Vec2;
  readonly clearedWings = new Set<number>();

  // the elevator that leads to the casino
  readonly portal: Vec2;
  portalOpen = false;

  // live "Lucky Streak" reels shown in the HUD
  liveReels: Reels | null = null;
  liveReelsKind: SpinKind = 'mixed';
  reelsSpunAt = -99;

  // activity state (null/empty outside the matching level kind)
  objective: Objective | null = null;
  pads: BetPad[] = [];
  /** Pad color that is currently safe / just won (roulette). */
  padWinner: PadColor | null = null;
  padCountdown = 0;
  boss: Enemy | null = null;

  private nextId = 1;

  constructor(
    readonly spec: LevelSpec,
    readonly theme: FloorTheme,
    readonly level: Level,
    readonly player: Player,
    readonly combo: ComboTracker,
    readonly rng: Rng,
  ) {
    this.checkpoint = { x: level.spawn.x, z: level.spawn.z };
    this.portal = { x: level.elevator.x, z: level.elevator.z };
  }

  newId(): number {
    return this.nextId++;
  }

  get enemiesAlive(): number {
    let n = 0;
    for (const e of this.enemies) if (e.alive) n++;
    return n;
  }
}
