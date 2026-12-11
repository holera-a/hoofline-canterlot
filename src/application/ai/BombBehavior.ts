import type { Enemy } from '../../domain/entities/Enemy';
import { dist } from '../../domain/math/geometry';
import type { EnemyBehavior, EnemyContext } from './EnemyBehavior';

/**
 * Parasprite bomber: sprints at the player, and once close it stops, swells and
 * detonates after a short fuse. Kill it before it gets close (or kick it away) and
 * nothing happens: its fuse is tied to the enemy, so a dead bomber is a defused bomber.
 * Phases: move -> windup (fuse) -> gone.
 */
export class BombBehavior implements EnemyBehavior {
  update(e: Enemy, ctx: EnemyContext, dt: number): void {
    const cfg = e.def.ai;
    if (cfg.kind !== 'bomb') return;
    if (e.phase === 'windup') {
      ctx.steer(e, 0, 0, 0, dt);
      e.phaseTime -= dt;
      if (e.phaseTime <= 0) ctx.combat.vanish(e);
      return;
    }
    const p = ctx.world.player;
    const d = dist(e.pos.x, e.pos.z, p.pos.x, p.pos.z);
    // weave a little so a stream of bolts does not trivially hit it
    const dir = ctx.pathDirection(e);
    const sway = Math.sin(e.age * 9 + e.id) * 0.45;
    ctx.steer(e, dir.x - dir.z * sway, dir.z + dir.x * sway, e.def.speed * ctx.speedScale, dt);
    if (d < cfg.trigger && ctx.hasLineOfSight(e)) {
      e.setPhase('windup', cfg.fuse);
      ctx.addHazard(e.pos.x, e.pos.z, cfg.radius, cfg.fuse, e.id);
      ctx.bus.emit({ type: 'telegraph', kind: 'fuse', x: e.pos.x, z: e.pos.z });
    }
  }

  touchHurts(): boolean {
    return false;
  }
}
