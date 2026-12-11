import type { Enemy } from '../../domain/entities/Enemy';
import { dist } from '../../domain/math/geometry';
import type { EnemyBehavior, EnemyContext } from './EnemyBehavior';

/**
 * Windigo: a fast, weaving flanker that vanishes in a puff of frost and reappears a few
 * units from the player (never closer than its range allows). The vanish is telegraphed.
 * Phases: move -> windup (fading out) -> move.
 */
export class BlinkBehavior implements EnemyBehavior {
  update(e: Enemy, ctx: EnemyContext, dt: number): void {
    const cfg = e.def.ai;
    if (cfg.kind !== 'blink') return;
    const p = ctx.world.player;
    if (e.phase === 'windup') {
      ctx.steer(e, 0, 0, 0, dt);
      e.phaseTime -= dt;
      if (e.phaseTime <= 0) {
        this.blink(e, ctx);
        e.setPhase('move');
        e.timer = cfg.every * ctx.rng.range(0.8, 1.3);
      }
      return;
    }
    const dir = ctx.pathDirection(e);
    const sway = Math.sin(e.age * 5 + e.id * 1.7) * 0.7;
    ctx.steer(e, dir.x - dir.z * sway, dir.z + dir.x * sway, e.def.speed * ctx.speedScale, dt);
    e.timer -= dt;
    if (e.timer <= 0 && dist(e.pos.x, e.pos.z, p.pos.x, p.pos.z) > cfg.range + 2) {
      e.setPhase('windup', 0.45);
      ctx.bus.emit({ type: 'telegraph', kind: 'blink', x: e.pos.x, z: e.pos.z });
    }
  }

  private blink(e: Enemy, ctx: EnemyContext): void {
    const cfg = e.def.ai;
    if (cfg.kind !== 'blink') return;
    const p = ctx.world.player;
    const level = ctx.world.level;
    for (let i = 0; i < 14; i++) {
      const a = ctx.rng.range(0, Math.PI * 2);
      const r = cfg.range * ctx.rng.range(0.8, 1.25);
      const x = p.pos.x + Math.cos(a) * r;
      const z = p.pos.z + Math.sin(a) * r;
      if (!level.isWalkable(x, z) || !level.hasLineOfSight(x, z, p.pos.x, p.pos.z)) continue;
      ctx.bus.emit({ type: 'blinked', fromX: e.pos.x, fromZ: e.pos.z, toX: x, toZ: z });
      e.pos.x = x;
      e.pos.z = z;
      e.vel.x = 0;
      e.vel.z = 0;
      return;
    }
  }

  touchHurts(): boolean {
    return true;
  }
}
