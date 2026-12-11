import type { EventBus } from '../EventBus';
import type { GameWorld } from '../GameWorld';
import type { CombatService } from '../systems/CombatService';
import type { EnemySystem } from '../systems/EnemySystem';

/** Everything a level mode may use. */
export interface ModeServices {
  readonly world: GameWorld;
  readonly bus: EventBus;
  readonly combat: CombatService;
  readonly enemies: EnemySystem;
}

/**
 * Strategy interface for the kinds of levels (clear a building, shooting
 * gallery, roulette, boss fight). LevelSimulation runs the shared systems; the
 * mode only decides WHO appears, WHAT the objective is and WHEN the level is won.
 */
export interface LevelMode {
  /** Called once when the level is created. */
  setup(): void;
  /** Called every simulated frame while the level is running. */
  update(dt: number): void;
  /** True when the objective is fulfilled (the elevator opens). */
  readonly complete: boolean;
  dispose(): void;
}
