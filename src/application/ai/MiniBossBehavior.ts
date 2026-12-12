import { ENEMIES, type EnemyId } from '../../domain/content/enemies';
import type { Enemy } from '../../domain/entities/Enemy';
import { clamp, damp, dist } from '../../domain/math/geometry';
import type { EnemyBehavior, EnemyContext } from './EnemyBehavior';

/**
 * The floor bosses. Each one has its own set of unusual attacks, chosen in a rotation that gets
 * longer and faster in three stages (by remaining health). Every attack is telegraphed: a
 * `telegraph` event (warning ring / sound) and a `bossAttack` event (the HUD names the attack).
 *
 *  - Pit Boss (Canterlot Lobby): a ring of chips with a GAP to slip through, dice that land as
 *    explosions where you are AND where you are going, a charge that drops chip mines, and
 *    "Security!" (drones).
 *  - One-Armed Bandit (Slot Hall): a slot machine on legs that SPINS ITS OWN REELS and does what
 *    they show: cherries = aimed bursts with lead, BAR = a rotating four-arm laser sweep,
 *    sevens = a rain of coin bombs around you, a jackpot (stage 3) = all of it at once.
 *  - Queen Chrysalis (Discord's Menagerie): mirror images that shoot too (find the real one),
 *    a spiral of green fire, a dive that blinks next to you and slams, and a changeling swarm.
 */
type Attack =
  | 'chips' | 'dice' | 'charge' | 'security' | 'cards'
  | 'spin' | 'cherry' | 'bar' | 'sevens' | 'jackpot'
  | 'mirror' | 'greenfire' | 'dive' | 'swarm';

/** Bosses only start an attack within this distance and with a line of sight. */
const ATTACK_RANGE = 22;
/** Boss bolts fade after this long (about 25 units): they do not cross the whole map. */
const BOLT_LIFE = 1.8;

const ROTATIONS: Partial<Record<EnemyId, readonly (readonly Attack[])[]>> = {
  pitBoss: [
    ['cards', 'chips', 'dice', 'charge'],
    ['chips', 'dice', 'charge', 'security', 'cards'],
    ['dice', 'charge', 'chips', 'cards', 'security', 'charge'],
  ],
  bandit: [['spin'], ['spin'], ['spin']],
  chrysalis: [
    ['greenfire', 'dive', 'mirror'],
    ['mirror', 'greenfire', 'dive', 'swarm'],
    ['dive', 'mirror', 'greenfire', 'dive', 'swarm'],
  ],
};

/** Reel results of the One-Armed Bandit by stage. */
const BANDIT_ROLLS: readonly (readonly Attack[])[] = [
  ['cherry', 'bar', 'sevens', 'cherry'],
  ['cherry', 'bar', 'sevens', 'bar', 'sevens'],
  ['bar', 'sevens', 'jackpot', 'cherry', 'jackpot'],
];

export class MiniBossBehavior implements EnemyBehavior {
  /** Where each boss stood a moment ago (stuck detection). */
  private readonly anchors = new Map<number, { x: number; z: number; t: number }>();

  update(e: Enemy, ctx: EnemyContext, dt: number): void {
    const frac = e.hp / e.maxHp;
    const stage: 1 | 2 | 3 = frac > 0.66 ? 1 : frac > 0.33 ? 2 : 3;
    if (stage > e.stageSeen) {
      e.stageSeen = stage;
      e.pattern = 0;
      ctx.bus.emit({ type: 'bossAttack', enemy: e.def.id, attack: 'enrage', stage });
      e.timer = Math.min(e.timer, 0.6);
    }

    if (e.phase === 'attack' || e.phase === 'charge') {
      e.phaseTime -= dt;
      this.perform(e, ctx, dt, stage);
      if (e.phaseTime <= 0) {
        e.setPhase('move');
        e.timer = Math.max(1.0, 2.5 - stage * 0.4); // a real breather between attacks
      }
      return;
    }

    this.move(e, ctx, dt, stage);
    this.unstick(e, ctx, dt);
    e.timer -= dt;
    // attack only with a clear view and within range: no more shots across the whole map
    const p = ctx.world.player;
    const inRange = dist(e.pos.x, e.pos.z, p.pos.x, p.pos.z) < ATTACK_RANGE && ctx.hasLineOfSight(e);
    if (e.timer <= 0 && inRange) {
      const rotation = ROTATIONS[e.def.id]![stage - 1]!;
      e.attack = rotation[e.pattern % rotation.length]!;
      e.pattern += 1;
      e.counter = 0;
      this.start(e, ctx, stage);
    }
  }

  /**
   * A big body can wedge itself in a doorway: if the boss hardly moved for a while although it
   * wants to walk, it hops a few steps along its path (and the HUD sees a blink).
   */
  private unstick(e: Enemy, ctx: EnemyContext, dt: number): void {
    let a = this.anchors.get(e.id);
    if (!a) this.anchors.set(e.id, (a = { x: e.pos.x, z: e.pos.z, t: 0 }));
    if (dist(e.pos.x, e.pos.z, a.x, a.z) > 0.8) {
      a.x = e.pos.x;
      a.z = e.pos.z;
      a.t = 0;
      return;
    }
    a.t += dt;
    if (a.t < 1.4) return;
    a.t = 0;
    const dir = ctx.pathDirection(e);
    if (dir.x === 0 && dir.z === 0) return;
    const from = { x: e.pos.x, z: e.pos.z };
    const hop = ctx.world.level.nearestOpenSpot(e.pos.x + dir.x * 3, e.pos.z + dir.z * 3, e.radius);
    e.pos.x = hop.x;
    e.pos.z = hop.z;
    a.x = e.pos.x;
    a.z = e.pos.z;
    ctx.bus.emit({ type: 'blinked', fromX: from.x, fromZ: from.z, toX: e.pos.x, toZ: e.pos.z });
  }

  touchHurts(): boolean {
    return true;
  }

  // ------------------------------------------------------------- movement
  private move(e: Enemy, ctx: EnemyContext, dt: number, stage: number): void {
    const p = ctx.world.player;
    const d = dist(e.pos.x, e.pos.z, p.pos.x, p.pos.z);
    const keep = e.def.id === 'bandit' ? 8 : e.def.id === 'chrysalis' ? 9 : 6;
    let dir = ctx.pathDirection(e);
    if (d < keep && ctx.hasLineOfSight(e)) {
      // circle around the player instead of walking into them
      const side = e.id % 2 === 0 ? 1 : -1;
      dir = { x: (-(p.pos.z - e.pos.z) / (d || 1)) * side, z: ((p.pos.x - e.pos.x) / (d || 1)) * side };
    }
    ctx.steer(e, dir.x, dir.z, e.def.speed * ctx.speedScale * (1 + (stage - 1) * 0.15), dt);
    this.face(e, p.pos.x, p.pos.z);
  }

  private face(e: Enemy, x: number, z: number): void {
    const fx = x - e.pos.x;
    const fz = z - e.pos.z;
    const l = Math.hypot(fx, fz) || 1;
    e.facing.x = fx / l;
    e.facing.z = fz / l;
  }

  private announce(e: Enemy, ctx: EnemyContext, attack: Attack, stage: number): void {
    ctx.bus.emit({ type: 'bossAttack', enemy: e.def.id, attack, stage });
  }

  private aimAt(e: Enemy, ctx: EnemyContext, speed: number, lead: number): number {
    const p = ctx.world.player;
    const t = dist(e.pos.x, e.pos.z, p.pos.x, p.pos.z) / speed;
    return Math.atan2(p.pos.z + p.vel.z * t * lead - e.pos.z, p.pos.x + p.vel.x * t * lead - e.pos.x);
  }

  // ------------------------------------------------------------- attacks
  private start(e: Enemy, ctx: EnemyContext, stage: number): void {
    const p = ctx.world.player;
    let attack = e.attack as Attack;
    if (attack === 'spin') {
      // the bandit rolls its own reels: what comes up is what you get
      const rolls = BANDIT_ROLLS[stage - 1]!;
      attack = rolls[Math.floor(ctx.rng.next() * rolls.length)]!;
      e.attack = attack;
      ctx.bus.emit({ type: 'telegraph', kind: 'aim', x: e.pos.x, z: e.pos.z });
    }
    this.announce(e, ctx, attack, stage);
    switch (attack) {
      case 'chips':
        e.setPhase('attack', 1.6);
        ctx.bus.emit({ type: 'telegraph', kind: 'aim', x: e.pos.x, z: e.pos.z });
        break;
      case 'cards':
        e.setPhase('attack', 1.4);
        break;
      case 'dice': {
        e.setPhase('attack', 1.2);
        ctx.bus.emit({ type: 'telegraph', kind: 'rain', x: p.pos.x, z: p.pos.z });
        // one die where you stand, one where you are running to, small ones around
        const lead = 1.1;
        ctx.addHazard(p.pos.x, p.pos.z, 3.3, 1.05);
        ctx.addHazard(p.pos.x + p.vel.x * lead, p.pos.z + p.vel.z * lead, 3.3, 1.3);
        for (let i = 0; i < 2 + stage; i++) {
          const a = ctx.rng.range(0, Math.PI * 2);
          ctx.addHazard(p.pos.x + Math.cos(a) * 5, p.pos.z + Math.sin(a) * 5, 2.2, 1.2 + i * 0.15);
        }
        break;
      }
      case 'charge': {
        e.setPhase('attack', 0.55 + 0.75);
        e.counter = 0;
        const a = Math.atan2(p.pos.z - e.pos.z, p.pos.x - e.pos.x);
        e.lockDir.x = Math.cos(a);
        e.lockDir.z = Math.sin(a);
        ctx.bus.emit({ type: 'telegraph', kind: 'charge', x: e.pos.x, z: e.pos.z });
        break;
      }
      case 'security':
      case 'swarm': {
        e.setPhase('attack', 1.1);
        ctx.bus.emit({ type: 'telegraph', kind: 'summon', x: e.pos.x, z: e.pos.z });
        const n = attack === 'swarm' ? 2 + stage : stage;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + ctx.rng.range(0, 1);
          const kind = attack === 'swarm' && i === 0 ? 'medic' : attack === 'swarm' && i % 3 === 1 ? 'mage' : 'drone';
          const spot = ctx.world.level.nearestOpenSpot(e.pos.x + Math.cos(a) * 5, e.pos.z + Math.sin(a) * 5, ENEMIES[kind].radius, e.pos);
          ctx.spawnEnemy(kind, spot.x, spot.z, 0.7 + i * 0.12);
        }
        break;
      }
      case 'cherry':
        e.setPhase('attack', 1.9);
        break;
      case 'bar':
        e.setPhase('attack', 2.4 + stage * 0.3);
        ctx.bus.emit({ type: 'telegraph', kind: 'spiral', x: e.pos.x, z: e.pos.z });
        break;
      case 'sevens': {
        e.setPhase('attack', 1.6);
        ctx.bus.emit({ type: 'telegraph', kind: 'rain', x: p.pos.x, z: p.pos.z });
        const n = 5 + stage * 2;
        for (let i = 0; i < n; i++) {
          const a = ctx.rng.range(0, Math.PI * 2);
          const r = ctx.rng.range(0.5, 7);
          ctx.addHazard(p.pos.x + Math.cos(a) * r, p.pos.z + Math.sin(a) * r, 2.3, 0.9 + i * 0.09);
        }
        break;
      }
      case 'jackpot': {
        e.setPhase('attack', 2.6);
        ctx.bus.emit({ type: 'telegraph', kind: 'spiral', x: e.pos.x, z: e.pos.z });
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          ctx.addHazard(p.pos.x + Math.cos(a) * 4.5, p.pos.z + Math.sin(a) * 4.5, 2.2, 1.4);
        }
        break;
      }
      case 'greenfire':
        e.setPhase('attack', 2.6);
        ctx.bus.emit({ type: 'telegraph', kind: 'spiral', x: e.pos.x, z: e.pos.z });
        break;
      case 'mirror': {
        e.setPhase('attack', 0.9);
        ctx.bus.emit({ type: 'telegraph', kind: 'blink', x: e.pos.x, z: e.pos.z });
        // mirror images appear around her, then she swaps places with one of the spots
        const n = 1 + stage;
        const spots: { x: number; z: number }[] = [];
        for (let i = 0; i < n + 1; i++) {
          const a = (i / (n + 1)) * Math.PI * 2 + ctx.rng.range(0, 0.5);
          const level = ctx.world.level;
          // an open spot in plain view: never inside a wall, outside the building or in another room
          spots.push(level.nearestOpenSpot(e.pos.x + Math.cos(a) * 6, e.pos.z + Math.sin(a) * 6, e.radius, e.pos));
        }
        const real = Math.floor(ctx.rng.next() * spots.length);
        spots.forEach((s, i) => {
          if (i === real) return;
          ctx.spawnEnemy('decoy', s.x, s.z, 0.35);
        });
        const from = { x: e.pos.x, z: e.pos.z };
        e.pos.x = spots[real]!.x;
        e.pos.z = spots[real]!.z;
        ctx.bus.emit({ type: 'blinked', fromX: from.x, fromZ: from.z, toX: e.pos.x, toZ: e.pos.z });
        break;
      }
      case 'dive': {
        e.setPhase('attack', 1.3);
        const a = ctx.rng.range(0, Math.PI * 2);
        const target = ctx.world.level.nearestOpenSpot(p.pos.x + Math.cos(a) * 3.2, p.pos.z + Math.sin(a) * 3.2, e.radius, p.pos);
        e.lockDir.x = target.x;
        e.lockDir.z = target.z;
        ctx.bus.emit({ type: 'telegraph', kind: 'blink', x: target.x, z: target.z });
        break;
      }
    }
  }

  private perform(e: Enemy, ctx: EnemyContext, dt: number, stage: number): void {
    const p = ctx.world.player;
    const sp = ctx.speedScale;
    switch (e.attack as Attack) {
      case 'chips': {
        // two rings of chips, each with a gap facing you: slip through it
        const times = [1.1, 0.45];
        if (e.counter < 2 && e.phaseTime <= times[e.counter]!) {
          const n = 18 + stage * 3;
          const toward = Math.atan2(p.pos.z - e.pos.z, p.pos.x - e.pos.x) + (e.counter === 1 ? 0.6 : 0);
          for (let i = 0; i < n; i++) {
            const a = toward + (i / n) * Math.PI * 2;
            if (Math.abs(Math.atan2(Math.sin(a - toward), Math.cos(a - toward))) < 0.45) continue;
            ctx.combat.spawnEnemyBolt(e.pos.x, e.pos.z, a, 9 * sp, 0xe3b341, BOLT_LIFE);
          }
          e.counter += 1;
        }
        e.vel.x = damp(e.vel.x, 0, 8, dt);
        e.vel.z = damp(e.vel.z, 0, 8, dt);
        break;
      }
      case 'cards': {
        // alternating fans of playing cards
        e.timer -= dt;
        if (e.timer <= 0 && e.counter < 2 + stage) {
          e.timer = 0.32;
          const base = this.aimAt(e, ctx, 16, 0.5) + (e.counter % 2 ? 0.12 : -0.12);
          const n = 4 + stage;
          for (let i = 0; i < n; i++) ctx.combat.spawnEnemyBolt(e.pos.x, e.pos.z, base + (i - (n - 1) / 2) * 0.18, 13 * sp, 0xefe3c4, BOLT_LIFE);
          e.counter += 1;
        }
        break;
      }
      case 'charge': {
        if (e.phaseTime > 0.75) {
          e.vel.x = damp(e.vel.x, 0, 12, dt); // wind-up
          e.vel.z = damp(e.vel.z, 0, 12, dt);
        } else {
          e.vel.x = e.lockDir.x * 21 * sp;
          e.vel.z = e.lockDir.z * 21 * sp;
          e.timer -= dt;
          if (e.timer <= 0) {
            e.timer = 0.16;
            ctx.addHazard(e.pos.x, e.pos.z, 1.9, 0.9); // chip mines behind
          }
          if (e.blocked) {
            // slammed into a wall: the whole room shakes
            e.phaseTime = 0;
            ctx.bus.emit({ type: 'explosion', x: e.pos.x, z: e.pos.z, radius: 2.2, color: 0xe3b341, hostile: true });
          }
        }
        break;
      }
      case 'cherry': {
        e.timer -= dt;
        if (e.timer <= 0 && e.counter < 3) {
          e.timer = 0.55;
          const speed = 14 * sp;
          const base = this.aimAt(e, ctx, speed, 0.85);
          for (let i = 0; i < 4; i++) ctx.combat.spawnEnemyBolt(e.pos.x, e.pos.z, base + (i - 1.5) * 0.09, speed + i * 0.6, 0xd4202c, BOLT_LIFE);
          e.counter += 1;
        }
        e.vel.x = damp(e.vel.x, 0, 8, dt);
        e.vel.z = damp(e.vel.z, 0, 8, dt);
        break;
      }
      case 'bar':
      case 'jackpot':
      case 'greenfire': {
        e.timer -= dt;
        if (e.timer <= 0) {
          const jackpot = e.attack === 'jackpot';
          const green = e.attack === 'greenfire';
          e.timer = green ? 0.1 : 0.085;
          const arms = green ? 3 : jackpot ? 4 : 3;
          const turn = (green ? 0.36 : 0.19) * (e.id % 2 ? 1 : -1);
          for (let a = 0; a < arms; a++) {
            const angle = e.counter * turn + (a / arms) * Math.PI * 2;
            ctx.combat.spawnEnemyBolt(e.pos.x, e.pos.z, angle, (green ? 8.5 : 10) * sp, green ? 0x7dff6b : jackpot ? 0xffd23f : 0x4dd2ff, BOLT_LIFE);
          }
          e.counter += 1;
        }
        e.vel.x = damp(e.vel.x, 0, 6, dt);
        e.vel.z = damp(e.vel.z, 0, 6, dt);
        break;
      }
      case 'dive': {
        // vanish, then land next to the player with a slam ring
        if (e.counter === 0 && e.phaseTime <= 0.65) {
          e.counter = 1;
          const from = { x: e.pos.x, z: e.pos.z };
          e.pos.x = e.lockDir.x;
          e.pos.z = e.lockDir.z;
          ctx.bus.emit({ type: 'blinked', fromX: from.x, fromZ: from.z, toX: e.pos.x, toZ: e.pos.z });
          const n = 14 + stage * 4;
          for (let i = 0; i < n; i++) ctx.combat.spawnEnemyBolt(e.pos.x, e.pos.z, (i / n) * Math.PI * 2, 11 * sp, 0x7dff6b, BOLT_LIFE);
          ctx.bus.emit({ type: 'explosion', x: e.pos.x, z: e.pos.z, radius: 2.6, color: 0x7dff6b, hostile: true });
          if (dist(e.pos.x, e.pos.z, p.pos.x, p.pos.z) < 2.6 + p.radius) ctx.combat.hurtPlayer(e.pos.x, e.pos.z);
        }
        e.vel.x = 0;
        e.vel.z = 0;
        break;
      }
      default:
        e.vel.x = damp(e.vel.x, 0, 8, dt);
        e.vel.z = damp(e.vel.z, 0, 8, dt);
    }
    e.vel.x = clamp(e.vel.x, -30, 30);
    e.vel.z = clamp(e.vel.z, -30, 30);
  }
}
