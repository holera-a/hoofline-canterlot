import { Enemy } from '../../domain/entities/Enemy';
import { damp, dist } from '../../domain/math/geometry';
import { BlinkBehavior } from '../ai/BlinkBehavior';
import { MedicBehavior } from '../ai/MedicBehavior';
import { SnipeBehavior } from '../ai/SnipeBehavior';
import { SlamBehavior } from '../ai/SlamBehavior';
import { BombBehavior } from '../ai/BombBehavior';
import { BossBehavior } from '../ai/BossBehavior';
import { MiniBossBehavior } from '../ai/MiniBossBehavior';
import { NpcBehavior } from '../ai/NpcBehavior';
import { ChargerBehavior } from '../ai/ChargerBehavior';
import type { EnemyBehavior, EnemyContext } from '../ai/EnemyBehavior';
import { RushBehavior } from '../ai/RushBehavior';
import { ShooterBehavior } from '../ai/ShooterBehavior';
import { WanderBehavior } from '../ai/WanderBehavior';
import type { EventBus } from '../EventBus';
import type { GameWorld } from '../GameWorld';
import type { CombatService } from './CombatService';
import { ENEMIES, type EnemyId } from '../../domain/content/enemies';
import type { Vec2 } from '../../domain/math/geometry';

/** Moves and updates every enemy: idle/patrol guards, then the AI strategy once alerted. */
export class EnemySystem implements EnemyContext {
  private readonly behaviors: Record<string, EnemyBehavior> = {
    rush: new RushBehavior(),
    shoot: new ShooterBehavior(),
    charge: new ChargerBehavior(),
    boss: new BossBehavior(),
    miniboss: new MiniBossBehavior(),
    npc: new NpcBehavior(),
    wander: new WanderBehavior(),
    bomb: new BombBehavior(),
    slam: new SlamBehavior(),
    snipe: new SnipeBehavior(),
    blink: new BlinkBehavior(),
    medic: new MedicBehavior(),
    guard: new RushBehavior(),
  };
  private flowTimer = 0;
  readonly speedScale: number;

  constructor(
    readonly world: GameWorld,
    readonly bus: EventBus,
    readonly combat: CombatService,
  ) {
    this.speedScale = Math.min(1.5, 1 + (world.spec.difficulty - 1) * 0.35);
  }

  get rng() {
    return this.world.rng;
  }

  // ------------------------------------------------------ EnemyContext API
  hasLineOfSight(e: Enemy): boolean {
    const p = this.world.player.pos;
    return this.world.level.hasLineOfSight(e.pos.x, e.pos.z, p.x, p.z);
  }

  pathDirection(e: Enemy): Vec2 {
    const p = this.world.player.pos;
    if (this.hasLineOfSight(e)) {
      const d = dist(e.pos.x, e.pos.z, p.x, p.z) || 1;
      return { x: (p.x - e.pos.x) / d, z: (p.z - e.pos.z) / d };
    }
    return this.world.level.flow.directionAt(e.pos.x, e.pos.z) ?? { x: 0, z: 0 };
  }

  steer(e: Enemy, dirX: number, dirZ: number, speed: number, dt: number): void {
    const len = Math.hypot(dirX, dirZ);
    const tx = len > 0 ? (dirX / len) * speed : 0;
    const tz = len > 0 ? (dirZ / len) * speed : 0;
    e.vel.x = damp(e.vel.x, tx, 10, dt);
    e.vel.z = damp(e.vel.z, tz, 10, dt);
  }

  spawnEnemy(id: EnemyId, x: number, z: number, delay: number): void {
    // never appear inside a wall or outside the building
    const spot = this.world.level.nearestOpenSpot(x, z, ENEMIES[id].radius);
    this.world.pendingSpawns.push({ enemy: id, x: spot.x, z: spot.z, timer: delay, total: delay, alerted: true });
  }

  addHazard(x: number, z: number, radius: number, delay: number, owner?: number): void {
    this.world.hazards.push({ x, z, radius, timer: delay, total: delay, owner });
  }

  // ----------------------------------------------------------- main update
  update(dt: number): void {
    const { world } = this;
    this.flowTimer -= dt;
    if (this.flowTimer <= 0) {
      this.flowTimer = 0.2;
      world.level.updateFlow(world.player.pos);
    }
    this.processPendingSpawns(dt);

    const enemies = world.enemies;
    for (const e of enemies) {
      if (!e.alive) continue;
      e.age += dt;
      e.flash = Math.max(0, e.flash - dt);
      e.touchCooldown = Math.max(0, e.touchCooldown - dt);
      if (e.stun > 0) {
        e.stun -= dt;
        this.steer(e, 0, 0, 0, dt);
        this.integrate(e, dt);
        this.separate(e);
        continue;
      }

      if (e.alert === 'alerted') this.behaviors[e.def.ai.kind]!.update(e, this, dt);
      else this.guard(e, dt);

      this.integrate(e, dt);
      this.separate(e);
      this.touchPlayer(e);
    }
  }

  private processPendingSpawns(dt: number): void {
    const { world } = this;
    for (let i = world.pendingSpawns.length - 1; i >= 0; i--) {
      const s = world.pendingSpawns[i]!;
      s.timer -= dt;
      if (s.timer > 0) continue;
      world.pendingSpawns.splice(i, 1);
      const e = new Enemy(world.newId(), ENEMIES[s.enemy], s.x, s.z, world.spec.difficulty);
      e.timer = world.rng.range(0.6, 1.4);
      e.alert = s.alerted ? 'alerted' : 'idle';
      world.enemies.push(e);
      this.bus.emit({ type: 'enemySpawned', enemy: s.enemy, x: s.x, z: s.z });
    }
  }

  /** Idle guards stand still and look around; patrollers walk between waypoints. */
  private guard(e: Enemy, dt: number): void {
    if (e.alert === 'patrol' && e.waypoints.length > 0) {
      const target = e.waypoints[e.waypointIndex % e.waypoints.length]!;
      const d = dist(e.pos.x, e.pos.z, target.x, target.z);
      if (d < 0.8) e.waypointIndex += 1;
      this.steer(e, target.x - e.pos.x, target.z - e.pos.z, e.def.speed * 0.4, dt);
    } else {
      this.steer(e, 0, 0, 0, dt);
      e.timer -= dt;
      if (e.timer <= 0) {
        // glance in a random direction now and then
        const a = this.rng.range(0, Math.PI * 2);
        e.facing.x = Math.cos(a);
        e.facing.z = Math.sin(a);
        e.timer = this.rng.range(1.5, 3.5);
      }
    }
  }

  private integrate(e: Enemy, dt: number): void {
    const prevX = e.pos.x;
    const prevZ = e.pos.z;
    e.pos.x += (e.vel.x + e.knock.x) * dt;
    e.pos.z += (e.vel.z + e.knock.z) * dt;
    const decay = Math.exp(-9 * dt);
    e.knock.x *= decay;
    e.knock.z *= decay;
    e.blocked = this.world.level.settleCircle(e.pos, { x: prevX, z: prevZ }, e.radius);
    const speed = Math.hypot(e.vel.x, e.vel.z);
    if (speed > 0.6 && e.phase !== 'charge' && e.def.ai.kind !== 'boss' && e.def.ai.kind !== 'miniboss') {
      e.facing.x = damp(e.facing.x, e.vel.x / speed, 12, dt);
      e.facing.z = damp(e.facing.z, e.vel.z / speed, 12, dt);
    }
  }

  /** Enemies push each other apart so they do not stack into one blob. */
  private separate(e: Enemy): void {
    for (const o of this.world.enemies) {
      if (o === e || !o.alive) continue;
      const min = e.radius + o.radius;
      const dx = e.pos.x - o.pos.x;
      const dz = e.pos.z - o.pos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 >= min * min || d2 < 1e-6) continue;
      const d = Math.sqrt(d2);
      const push = (min - d) * 0.35;
      e.pos.x += (dx / d) * push;
      e.pos.z += (dz / d) * push;
    }
  }

  private touchPlayer(e: Enemy): void {
    if (e.alert !== 'alerted' || e.def.touchDamage <= 0 || e.touchCooldown > 0) return;
    if (!this.behaviors[e.def.ai.kind]!.touchHurts(e)) return;
    const p = this.world.player;
    if (dist(e.pos.x, e.pos.z, p.pos.x, p.pos.z) < e.radius + p.radius - 0.05) {
      e.touchCooldown = 0.6;
      this.combat.hurtPlayer(e.pos.x, e.pos.z);
    }
  }
}
