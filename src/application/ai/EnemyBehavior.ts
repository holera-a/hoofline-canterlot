import type { EnemyId } from '../../domain/content/enemies';
import type { Enemy } from '../../domain/entities/Enemy';
import type { Vec2 } from '../../domain/math/geometry';
import type { Rng } from '../../domain/math/rng';
import type { EventBus } from '../EventBus';
import type { GameWorld } from '../GameWorld';
import type { CombatService } from '../systems/CombatService';

/** Services a behaviour may use (it never touches systems or the renderer directly). */
export interface EnemyContext {
  readonly world: GameWorld;
  readonly bus: EventBus;
  readonly rng: Rng;
  readonly combat: CombatService;
  /** Multiplier for enemy speed (grows slowly in endless mode). */
  readonly speedScale: number;
  hasLineOfSight(e: Enemy): boolean;
  /** Unit vector the enemy should walk along to approach the player (flow field or straight). */
  pathDirection(e: Enemy): Vec2;
  /** Smoothly steer the enemy towards a desired velocity. */
  steer(e: Enemy, dirX: number, dirZ: number, speed: number, dt: number): void;
  /** Queue a telegraphed enemy spawn. */
  spawnEnemy(id: EnemyId, x: number, z: number, delay: number): void;
  addHazard(x: number, z: number, radius: number, delay: number, owner?: number): void;
}

/**
 * Strategy interface: one class per way of fighting. EnemySystem picks the
 * behaviour from the `ai.kind` field of the enemy definition.
 */
export interface EnemyBehavior {
  update(e: Enemy, ctx: EnemyContext, dt: number): void;
  /** Whether bumping into the player hurts right now. */
  touchHurts(e: Enemy): boolean;
}
