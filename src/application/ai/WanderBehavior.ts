import type { Enemy } from '../../domain/entities/Enemy';
import { dist } from '../../domain/math/geometry';
import type { EnemyBehavior, EnemyContext } from './EnemyBehavior';

/** Party piñata: harmless, runs away from the player and changes direction now and then. */
export class WanderBehavior implements EnemyBehavior {
  update(e: Enemy, ctx: EnemyContext, dt: number): void {
    if (e.def.ai.kind !== 'wander') return;
    const p = ctx.world.player;
    e.timer -= dt;
    if (e.timer <= 0) {
      const a = ctx.rng.range(0, Math.PI * 2);
      e.lockDir.x = Math.cos(a);
      e.lockDir.z = Math.sin(a);
      e.timer = ctx.rng.range(0.7, 1.8);
    }
    let dx = e.lockDir.x;
    let dz = e.lockDir.z;
    const d = dist(e.pos.x, e.pos.z, p.pos.x, p.pos.z);
    if (d < 7) {
      // flee from the player (but with some randomness, so they stay catchable)
      dx = dx * 0.4 + ((e.pos.x - p.pos.x) / (d || 1)) * 1.2;
      dz = dz * 0.4 + ((e.pos.z - p.pos.z) / (d || 1)) * 1.2;
    }
    ctx.steer(e, dx, dz, e.def.ai.speed, dt);
    if (e.blocked) e.timer = 0; // bumped into a wall: pick a new direction
  }

  touchHurts(): boolean {
    return false;
  }
}
