import type { Enemy } from '../../domain/entities/Enemy';
import { dist } from '../../domain/math/geometry';
import type { EnemyBehavior, EnemyContext } from './EnemyBehavior';

/**
 * Ursa Minor: a slow, heavy bear. Lumbers after the player; when close it rears up
 * (windup, a visible blast ring on the floor), slams the ground, then is winded for a moment.
 * The slam is a hazard owned by the bear, so killing it mid-windup cancels the blow.
 * Phases: move -> windup -> rest -> move.
 */
export class SlamBehavior implements EnemyBehavior {
  update(e: Enemy, ctx: EnemyContext, dt: number): void {
    const cfg = e.def.ai;
    if (cfg.kind !== 'slam') return;
    if (e.phase === 'windup') {
      ctx.steer(e, 0, 0, 0, dt);
      e.phaseTime -= dt;
      if (e.phaseTime <= 0) e.setPhase('rest', cfg.rest);
      return;
    }
    if (e.phase === 'rest') {
      ctx.steer(e, 0, 0, 0, dt);
      e.phaseTime -= dt;
      if (e.phaseTime <= 0) e.setPhase('move');
      return;
    }
    const p = ctx.world.player;
    const dir = ctx.pathDirection(e);
    ctx.steer(e, dir.x, dir.z, e.def.speed * ctx.speedScale, dt);
    if (dist(e.pos.x, e.pos.z, p.pos.x, p.pos.z) < cfg.trigger && ctx.hasLineOfSight(e)) {
      e.setPhase('windup', cfg.windup);
      ctx.addHazard(e.pos.x, e.pos.z, cfg.radius, cfg.windup, e.id);
      ctx.bus.emit({ type: 'telegraph', kind: 'slam', x: e.pos.x, z: e.pos.z });
    }
  }

  /** Only the slam and the body block hurt; a resting bear is safe to touch. */
  touchHurts(e: Enemy): boolean {
    return e.phase !== 'rest';
  }
}
