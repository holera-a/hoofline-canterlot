import { Enemy } from '../../domain/entities/Enemy';
import { dist } from '../../domain/math/geometry';
import type { EnemyBehavior, EnemyContext } from './EnemyBehavior';

/**
 * Changeling mage: keeps its distance, winds up (horn glows), then fires a
 * burst of green bolts. Phases: move -> aim -> fire -> move ...
 */
export class ShooterBehavior implements EnemyBehavior {
  update(e: Enemy, ctx: EnemyContext, dt: number): void {
    const cfg = e.def.ai;
    if (cfg.kind !== 'shoot') return;
    const p = ctx.world.player;
    const d = dist(e.pos.x, e.pos.z, p.pos.x, p.pos.z);
    const los = ctx.hasLineOfSight(e);

    switch (e.phase) {
      case 'aim': {
        ctx.steer(e, 0, 0, 0, dt);
        e.phaseTime -= dt;
        if (e.phaseTime <= 0) {
          e.setPhase('fire', 0);
          e.counter = cfg.burst;
          e.phaseTime = 0;
        }
        return;
      }
      case 'fire': {
        ctx.steer(e, 0, 0, 0, dt);
        e.phaseTime -= dt;
        if (e.phaseTime <= 0) {
          // lead the target: aim where the player will be when the bolt arrives (most of the way)
          const speed = cfg.bulletSpeed * ctx.speedScale;
          const t = dist(e.pos.x, e.pos.z, p.pos.x, p.pos.z) / speed;
          const angle = Math.atan2(p.pos.z + p.vel.z * t * 0.7 - e.pos.z, p.pos.x + p.vel.x * t * 0.7 - e.pos.x);
          ctx.combat.spawnEnemyBolt(e.pos.x + e.facing.x, e.pos.z + e.facing.z, angle, speed);
          e.counter -= 1;
          e.phaseTime = 0.11;
          if (e.counter <= 0) {
            e.setPhase('move');
            e.timer = cfg.fireEvery * ctx.rng.range(0.8, 1.25);
          }
        }
        return;
      }
      default: {
        let dx: number;
        let dz: number;
        const speed = e.def.speed * ctx.speedScale;
        if (!los || d > cfg.keepMax) {
          const dir = ctx.pathDirection(e); // approach
          dx = dir.x;
          dz = dir.z;
        } else if (d < cfg.keepMin) {
          dx = (e.pos.x - p.pos.x) / (d || 1); // back off
          dz = (e.pos.z - p.pos.z) / (d || 1);
        } else {
          const side = e.id % 2 === 0 ? 1 : -1; // strafe around the player
          dx = (-(p.pos.z - e.pos.z) / (d || 1)) * side;
          dz = ((p.pos.x - e.pos.x) / (d || 1)) * side;
        }
        ctx.steer(e, dx, dz, speed * (los && d >= cfg.keepMin ? 0.55 : 1), dt);

        e.timer -= dt;
        if (e.timer <= 0 && los && d < cfg.keepMax + 4) {
          e.setPhase('aim', 0.42);
          ctx.bus.emit({ type: 'telegraph', kind: 'aim', x: e.pos.x, z: e.pos.z });
        }
      }
    }
  }

  touchHurts(): boolean {
    return true;
  }
}
