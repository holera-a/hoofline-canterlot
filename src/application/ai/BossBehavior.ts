import { ENEMIES } from '../../domain/content/enemies';
import type { Enemy } from '../../domain/entities/Enemy';
import { damp } from '../../domain/math/geometry';
import type { EnemyBehavior, EnemyContext } from './EnemyBehavior';

type Attack = 'rain' | 'summon' | 'ring' | 'spiral' | 'shift';

/** Attack rotation per stage (stage = how hurt Discord is: 1 healthy, 3 enraged). */
const ROTATION: Record<1 | 2 | 3, Attack[]> = {
  1: ['rain', 'summon', 'ring'],
  2: ['spiral', 'ring', 'rain', 'summon'],
  3: ['shift', 'spiral', 'rain', 'ring', 'summon', 'spiral'],
};

/**
 * Discord, Spirit of Chaos. Floats along a lazy path and cycles through
 * attacks. Phase "move" = hovering, phase "attack" = performing `e.attack`.
 */
export class BossBehavior implements EnemyBehavior {
  update(e: Enemy, ctx: EnemyContext, dt: number): void {
    const stage: 1 | 2 | 3 = e.hp / e.maxHp > 0.66 ? 1 : e.hp / e.maxHp > 0.33 ? 2 : 3;
    this.hover(e, ctx, dt, stage);

    if (stage > e.stageSeen) {
      // Mercy at every stage change: a lucky apple falls and the boss pauses for a moment.
      e.stageSeen = stage;
      e.pattern = 0; // stage 3 opens with the chaos shift
      const p = ctx.world.player;
      p.heal(1);
      e.setPhase('move');
      e.timer = 2.4;
      ctx.bus.emit({ type: 'streakEffect', effect: 'heal', name: 'streak.luckyApple.name', text: 'streak.luckyApple.text', params: { stage }, color: 0xe3b341, buff: null });
    }

    if (e.phase === 'attack') {
      e.phaseTime -= dt;
      this.perform(e, ctx, dt, stage);
      if (e.phaseTime <= 0) {
        e.setPhase('move');
        e.timer = Math.max(0.5, 2.1 - stage * 0.5); // Discord does not rest for long
      }
      return;
    }

    e.timer -= dt;
    if (e.timer <= 0) {
      const list = ROTATION[stage];
      e.attack = list[e.pattern % list.length]!;
      e.pattern += 1;
      e.counter = 0;
      this.start(e, ctx, stage);
    }
  }

  touchHurts(): boolean {
    return true;
  }

  private hover(e: Enemy, ctx: EnemyContext, dt: number, stage: number): void {
    const t = e.age;
    const tx = Math.sin(t * 0.35) * 14;
    const tz = -6 + Math.cos(t * 0.27) * 6;
    const dx = tx - e.pos.x;
    const dz = tz - e.pos.z;
    const len = Math.hypot(dx, dz) || 1;
    const speed = e.def.speed * (1 + (stage - 1) * 0.25) * (e.phase === 'attack' ? 0.4 : 1);
    e.vel.x = damp(e.vel.x, (dx / len) * Math.min(speed, len * 2), 4, dt);
    e.vel.z = damp(e.vel.z, (dz / len) * Math.min(speed, len * 2), 4, dt);
    const p = ctx.world.player;
    const fx = p.pos.x - e.pos.x;
    const fz = p.pos.z - e.pos.z;
    const fl = Math.hypot(fx, fz) || 1;
    e.facing.x = fx / fl;
    e.facing.z = fz / fl;
  }

  private start(e: Enemy, ctx: EnemyContext, stage: number): void {
    const p = ctx.world.player;
    switch (e.attack as Attack) {
      case 'rain': {
        e.setPhase('attack', 2.0);
        ctx.bus.emit({ type: 'telegraph', kind: 'rain', x: p.pos.x, z: p.pos.z });
        const bombs = 6 + stage * 3;
        for (let i = 0; i < bombs; i++) {
          const a = ctx.rng.range(0, Math.PI * 2);
          const r = ctx.rng.range(0, 6.5);
          const x = Math.max(-26, Math.min(26, p.pos.x + Math.cos(a) * r));
          const z = Math.max(-18, Math.min(18, p.pos.z + Math.sin(a) * r));
          ctx.addHazard(x, z, 2.5, 1.1 + i * 0.1);
        }
        break;
      }
      case 'summon': {
        e.setPhase('attack', 1.2);
        ctx.bus.emit({ type: 'telegraph', kind: 'summon', x: e.pos.x, z: e.pos.z });
        const n = 2 + stage;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + ctx.rng.range(0, 1);
          const kind = stage === 3 && i % 2 === 0 ? 'mage' : 'drone';
          const spot = ctx.world.level.nearestOpenSpot(e.pos.x + Math.cos(a) * 5, e.pos.z + Math.sin(a) * 5, ENEMIES[kind].radius, e.pos);
          ctx.spawnEnemy(kind, spot.x, spot.z, 0.6 + i * 0.12);
        }
        break;
      }
      case 'ring':
        e.setPhase('attack', 1.3);
        ctx.bus.emit({ type: 'telegraph', kind: 'aim', x: e.pos.x, z: e.pos.z });
        break;
      case 'shift':
        e.setPhase('attack', 1.5);
        ctx.bus.emit({ type: 'telegraph', kind: 'shift', x: e.pos.x, z: e.pos.z });
        break;
      case 'spiral':
        e.setPhase('attack', 3.2);
        ctx.bus.emit({ type: 'telegraph', kind: 'spiral', x: e.pos.x, z: e.pos.z });
        break;
    }
  }

  private perform(e: Enemy, ctx: EnemyContext, dt: number, stage: number): void {
    if (e.attack === 'shift') {
      // Halfway through the telegraph the cover jumps to new spots.
      if (e.counter === 0 && e.phaseTime <= 0.75) {
        e.counter = 1;
        const p = ctx.world.player;
        const spots = ctx.world.level.rearrangeCover(ctx.rng, [p.pos, e.pos]);
        ctx.bus.emit({ type: 'coverShifted', spots });
      }
    } else if (e.attack === 'ring') {
      // two rings: when the attack has 1.2 s and 0.6 s left
      const fireTimes = [1.2, 0.6];
      if (e.counter < 2 && e.phaseTime <= fireTimes[e.counter]!) {
        const n = 16 + stage * 4;
        const offset = e.counter * 0.2;
        for (let i = 0; i < n; i++) {
          ctx.combat.spawnEnemyBolt(e.pos.x, e.pos.z, (i / n) * Math.PI * 2 + offset, 10 * ctx.speedScale, 0xff8a1f);
        }
        e.counter += 1;
      }
    } else if (e.attack === 'spiral') {
      e.timer -= dt;
      if (e.timer <= 0) {
        e.timer = 0.085;
        const arms = stage === 3 ? 3 : 2;
        for (let a = 0; a < arms; a++) {
          const angle = e.counter * 0.42 + (a / arms) * Math.PI * 2;
          ctx.combat.spawnEnemyBolt(e.pos.x, e.pos.z, angle, 9 * ctx.speedScale, 0x5fd0ff);
        }
        e.counter += 1;
      }
    }
  }
}
