import type { Enemy } from '../../domain/entities/Enemy';
import type { EnemyBehavior, EnemyContext } from './EnemyBehavior';

/** A friendly character: stands where it is and turns its head towards the player. */
export class NpcBehavior implements EnemyBehavior {
  update(e: Enemy, ctx: EnemyContext, dt: number): void {
    ctx.steer(e, 0, 0, 0, dt);
    const p = ctx.world.player.pos;
    const dx = p.x - e.pos.x;
    const dz = p.z - e.pos.z;
    const l = Math.hypot(dx, dz) || 1;
    e.facing.x = dx / l;
    e.facing.z = dz / l;
  }

  touchHurts(): boolean {
    return false;
  }
}
