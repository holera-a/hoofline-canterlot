import type { Enemy } from '../../domain/entities/Enemy';
import { angleDiff } from '../../domain/math/geometry';
import type { EnemyBehavior, EnemyContext } from './EnemyBehavior';

/**
 * Changeling sniper: sits far away, paints a red laser line on the player (the view
 * draws it from `facing`), tracks for a moment, LOCKS the aim for the last 0.35 s and then
 * fires one very fast bolt. Moving sideways after the lock is the way to dodge.
 * Phases: move -> aim -> (shot) -> move.
 */
export class SnipeBehavior implements EnemyBehavior {
  /** Seconds before the shot during which the laser no longer follows the player. */
  static readonly LOCK_TIME = 0.35;

  update(e: Enemy, ctx: EnemyContext, dt: number): void {
    const cfg = e.def.ai;
    if (cfg.kind !== 'snipe') return;
    const p = ctx.world.player;
    const dx = p.pos.x - e.pos.x;
    const dz = p.pos.z - e.pos.z;
    const d = Math.hypot(dx, dz) || 1;

    if (e.phase === 'aim') {
      ctx.steer(e, 0, 0, 0, dt);
      e.phaseTime -= dt;
      if (e.phaseTime > SnipeBehavior.LOCK_TIME) {
        // track: turn towards the player at a limited rate
        const want = Math.atan2(dz, dx);
        const have = Math.atan2(e.facing.z, e.facing.x);
        const next = have + angleDiff(have, want) * Math.min(1, dt * 7);
        e.facing.x = Math.cos(next);
        e.facing.z = Math.sin(next);
      }
      if (e.phaseTime <= 0) {
        const angle = Math.atan2(e.facing.z, e.facing.x);
        ctx.combat.spawnEnemyBolt(e.pos.x + e.facing.x, e.pos.z + e.facing.z, angle, cfg.bulletSpeed * ctx.speedScale, 0xff3a2a);
        e.setPhase('move');
        e.timer = cfg.cooldown * ctx.rng.range(0.85, 1.2);
      }
      return;
    }

    const los = ctx.hasLineOfSight(e);
    const speed = e.def.speed * ctx.speedScale;
    if (!los || d > cfg.keepMax) {
      const dir = ctx.pathDirection(e);
      ctx.steer(e, dir.x, dir.z, speed, dt);
    } else if (d < cfg.keepMin) {
      ctx.steer(e, -dx / d, -dz / d, speed, dt); // back away to keep the distance
    } else {
      ctx.steer(e, 0, 0, 0, dt);
      e.facing.x = dx / d;
      e.facing.z = dz / d;
    }
    e.timer -= dt;
    if (e.timer <= 0 && los && d < cfg.keepMax + 5) {
      e.setPhase('aim', cfg.aim);
      ctx.bus.emit({ type: 'telegraph', kind: 'snipe', x: e.pos.x, z: e.pos.z });
    }
  }

  touchHurts(): boolean {
    return true;
  }
}
