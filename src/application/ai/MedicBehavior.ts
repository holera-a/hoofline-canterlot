import type { Enemy } from '../../domain/entities/Enemy';
import { dist } from '../../domain/math/geometry';
import type { EnemyBehavior, EnemyContext } from './EnemyBehavior';

/** Enemies a medic will not patch up (bosses, bombs and harmless party guests). */
const NOT_HEALED = new Set(['discord', 'pinata', 'goldPinata', 'bomber']);

/**
 * Changeling medic: stays behind its friends, runs from the player, and every couple of
 * seconds patches up the most wounded ally in sight. It is fragile, so killing medics first is
 * the right call; they never heal themselves.
 */
export class MedicBehavior implements EnemyBehavior {
  update(e: Enemy, ctx: EnemyContext, dt: number): void {
    const cfg = e.def.ai;
    if (cfg.kind !== 'medic') return;
    const p = ctx.world.player;
    const d = dist(e.pos.x, e.pos.z, p.pos.x, p.pos.z) || 1;
    const speed = e.def.speed * ctx.speedScale;

    // the wounded ally nearest to this medic, if any
    let patient: Enemy | null = null;
    let patientD = Infinity;
    for (const o of ctx.world.enemies) {
      if (o === e || !o.alive || o.hp >= o.maxHp || NOT_HEALED.has(o.def.id)) continue;
      const od = dist(e.pos.x, e.pos.z, o.pos.x, o.pos.z);
      if (od < patientD && od < cfg.range * 1.8) {
        patient = o;
        patientD = od;
      }
    }

    if (d < cfg.keep) {
      ctx.steer(e, (e.pos.x - p.pos.x) / d, (e.pos.z - p.pos.z) / d, speed, dt); // flee
    } else if (patient && patientD > 3.5) {
      ctx.steer(e, patient.pos.x - e.pos.x, patient.pos.z - e.pos.z, speed * 0.8, dt);
    } else if (!patient) {
      const dir = ctx.pathDirection(e); // look for the fight, but stay well back
      ctx.steer(e, dir.x, dir.z, d > cfg.keep + 5 ? speed * 0.7 : 0, dt);
    } else {
      ctx.steer(e, 0, 0, 0, dt);
    }

    e.timer -= dt;
    if (e.timer <= 0 && patient && patientD <= cfg.range) {
      const hasLos = ctx.world.level.hasLineOfSight(e.pos.x, e.pos.z, patient.pos.x, patient.pos.z);
      if (hasLos) {
        patient.hp = Math.min(patient.maxHp, patient.hp + cfg.heal);
        e.timer = cfg.every;
        ctx.bus.emit({ type: 'enemyHealed', x: e.pos.x, z: e.pos.z, tx: patient.pos.x, tz: patient.pos.z });
      }
    }
    if (e.timer < 0) e.timer = 0;
  }

  touchHurts(): boolean {
    return true;
  }
}
