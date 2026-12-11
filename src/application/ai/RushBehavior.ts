import type { Enemy } from '../../domain/entities/Enemy';
import type { EnemyBehavior, EnemyContext } from './EnemyBehavior';

/** Changeling drone: runs straight at the player (around walls via the flow field). */
export class RushBehavior implements EnemyBehavior {
  update(e: Enemy, ctx: EnemyContext, dt: number): void {
    const dir = ctx.pathDirection(e);
    ctx.steer(e, dir.x, dir.z, e.def.speed * ctx.speedScale, dt);
  }

  touchHurts(): boolean {
    return true;
  }
}
