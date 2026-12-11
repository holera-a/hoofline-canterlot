import type { Enemy } from '../../domain/entities/Enemy';
import { dist } from '../../domain/math/geometry';
import type { EnemyBehavior, EnemyContext } from './EnemyBehavior';

/**
 * Timberwolf: chases, then telegraphs ("windup") and charges in a straight
 * line; if it hits a wall it is stunned for a moment.
 * Phases: move -> windup -> charge -> rest -> move.
 */
export class ChargerBehavior implements EnemyBehavior {
  update(e: Enemy, ctx: EnemyContext, dt: number): void {
    const cfg = e.def.ai;
    if (cfg.kind !== 'charge') return;
    const p = ctx.world.player;
    const d = dist(e.pos.x, e.pos.z, p.pos.x, p.pos.z);

    switch (e.phase) {
      case 'windup': {
        ctx.steer(e, 0, 0, 0, dt);
        e.phaseTime -= dt;
        if (e.phaseTime <= 0) {
          const len = d || 1;
          e.lockDir.x = (p.pos.x - e.pos.x) / len;
          e.lockDir.z = (p.pos.z - e.pos.z) / len;
          e.setPhase('charge', cfg.chargeTime);
        }
        return;
      }
      case 'charge': {
        e.vel.x = e.lockDir.x * cfg.chargeSpeed;
        e.vel.z = e.lockDir.z * cfg.chargeSpeed;
        e.facing.x = e.lockDir.x;
        e.facing.z = e.lockDir.z;
        e.phaseTime -= dt;
        if (e.phaseTime <= 0 || e.blocked) {
          if (e.blocked) ctx.bus.emit({ type: 'impact', x: e.pos.x, z: e.pos.z, color: 0xffb066, wall: true });
          e.setPhase('rest', cfg.rest);
        }
        return;
      }
      case 'rest': {
        ctx.steer(e, 0, 0, 0, dt);
        e.phaseTime -= dt;
        if (e.phaseTime <= 0) {
          e.setPhase('move');
          e.timer = ctx.rng.range(1.2, 2.4);
        }
        return;
      }
      default: {
        const dir = ctx.pathDirection(e);
        ctx.steer(e, dir.x, dir.z, e.def.speed * ctx.speedScale, dt);
        e.timer -= dt;
        if (e.timer <= 0 && d < 11 && d > 3 && ctx.hasLineOfSight(e)) {
          e.setPhase('windup', cfg.windup);
          ctx.bus.emit({ type: 'telegraph', kind: 'charge', x: e.pos.x, z: e.pos.z });
        }
      }
    }
  }

  touchHurts(e: Enemy): boolean {
    return e.phase !== 'rest' && e.phase !== 'windup';
  }
}
