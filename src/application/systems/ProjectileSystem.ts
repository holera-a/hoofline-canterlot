import type { Projectile } from '../../domain/entities/Projectile';
import { dist, distPointToSegment } from '../../domain/math/geometry';
import type { EventBus } from '../EventBus';
import type { GameWorld } from '../GameWorld';
import type { CombatService } from './CombatService';

/**
 * Moves bullets with SWEPT collision: each frame the bullet travels along a
 * segment, which is tested against walls (ray/box) and enemies (distance from
 * the segment). That way even a fast bullet can never tunnel through a target.
 */
export class ProjectileSystem {
  constructor(
    private readonly world: GameWorld,
    private readonly bus: EventBus,
    private readonly combat: CombatService,
  ) {}

  update(dt: number): void {
    const { world } = this;
    for (const b of world.projectiles) {
      if (b.dead) continue;
      b.age += dt;
      b.life -= dt;
      if (b.life <= 0) {
        this.expire(b);
        continue;
      }
      const ax = b.pos.x;
      const az = b.pos.z;
      const bx = ax + b.vel.x * dt;
      const bz = az + b.vel.z * dt;

      // ---- walls ----
      const wall = world.level.raycast(ax, az, bx, bz);
      if (wall) {
        const hx = ax + (bx - ax) * wall.t;
        const hz = az + (bz - az) * wall.t;
        this.bus.emit({ type: 'impact', x: hx, z: hz, color: b.color, wall: true });
        if (b.bounceLeft > 0 && (wall.nx !== 0 || wall.nz !== 0)) {
          // ricochet: mirror the velocity around the wall normal
          const dot = b.vel.x * wall.nx + b.vel.z * wall.nz;
          b.vel.x -= 2 * dot * wall.nx;
          b.vel.z -= 2 * dot * wall.nz;
          b.bounceLeft -= 1;
          b.pos.x = hx + wall.nx * 0.06;
          b.pos.z = hz + wall.nz * 0.06;
          b.hitIds.clear(); // may hit the same enemy again after a bounce
          continue;
        }
        b.pos.x = hx;
        b.pos.z = hz;
        this.expire(b, true);
        continue;
      }

      // ---- targets ----
      if (b.owner === 'player') {
        if (this.hitEnemies(b, ax, az, bx, bz)) continue;
      } else {
        const p = world.player;
        if (p.alive && distPointToSegment(p.pos.x, p.pos.z, ax, az, bx, bz) < p.radius + b.radius * 0.6) {
          b.dead = true;
          this.bus.emit({ type: 'impact', x: p.pos.x, z: p.pos.z, color: b.color, wall: false });
          this.combat.hurtPlayer(ax, az);
          continue;
        }
      }
      b.pos.x = bx;
      b.pos.z = bz;
    }
  }

  /** Returns true when the bullet was consumed. */
  private hitEnemies(b: Projectile, ax: number, az: number, bx: number, bz: number): boolean {
    const { world } = this;
    const speed = Math.hypot(b.vel.x, b.vel.z) || 1;
    const dirX = b.vel.x / speed;
    const dirZ = b.vel.z / speed;

    // check enemies in order of distance along the path so piercing hits the nearest first
    const candidates = world.enemies
      .filter((e) => e.alive && !b.hitIds.has(e.id) && distPointToSegment(e.pos.x, e.pos.z, ax, az, bx, bz) < e.radius + b.radius)
      .sort((p, q) => dist(ax, az, p.pos.x, p.pos.z) - dist(ax, az, q.pos.x, q.pos.z));

    for (const e of candidates) {
      b.hitIds.add(e.id);
      this.bus.emit({ type: 'impact', x: e.pos.x, z: e.pos.z, color: b.color, wall: false });
      if (b.explode > 0) {
        b.pos.x = e.pos.x;
        b.pos.z = e.pos.z;
        this.expire(b, true);
        return true;
      }
      this.combat.damageEnemy(e, b.damage, { crit: b.crit, dirX, dirZ, knock: b.knock, ranged: true });
      if (b.pierceLeft <= 0) {
        b.dead = true;
        return true;
      }
      b.pierceLeft -= 1;
    }
    return false;
  }

  /** Bullet ends: cannon shells explode, everything else just disappears. */
  private expire(b: Projectile, byImpact = false): void {
    if (b.dead) return;
    b.dead = true;
    if (b.owner === 'player' && b.explode > 0) {
      this.combat.explode(b.pos.x, b.pos.z, b.explode, b.damage, b.knock, b.color);
    } else if (!byImpact) {
      this.bus.emit({ type: 'impact', x: b.pos.x, z: b.pos.z, color: b.color, wall: false });
    }
  }
}
