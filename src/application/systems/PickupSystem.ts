import { dist } from '../../domain/math/geometry';
import type { EventBus } from '../EventBus';
import type { GameWorld } from '../GameWorld';

/**
 * Coins burst out of enemies, slow down, get pulled in by the magnet and are collected.
 * Apples are not pulled: the player walks over one to eat it, and only when hurt
 * (a full-health player leaves it on the floor for later).
 */
export class PickupSystem {
  constructor(
    private readonly world: GameWorld,
    private readonly bus: EventBus,
  ) {}

  update(dt: number): void {
    const { world } = this;
    const p = world.player;
    const magnetRange = 3.4 * p.mods.magnet;

    for (const c of world.pickups) {
      if (c.dead) continue;
      c.age += dt;
      const d = dist(c.pos.x, c.pos.z, p.pos.x, p.pos.z);

      const apple = c.kind === 'apple';
      if (!apple && p.alive && c.age > 0.35 && d < magnetRange) {
        // accelerate towards the player
        const pull = 38 * (1 - d / (magnetRange + 0.01)) + 10;
        c.vel.x += ((p.pos.x - c.pos.x) / (d || 1)) * pull * dt * 6;
        c.vel.z += ((p.pos.z - c.pos.z) / (d || 1)) * pull * dt * 6;
      } else {
        const drag = Math.exp(-4 * dt);
        c.vel.x *= drag;
        c.vel.z *= drag;
      }
      c.pos.x += c.vel.x * dt;
      c.pos.z += c.vel.z * dt;
      world.level.resolveCircle(c.pos, 0.25);

      if (apple) {
        if (p.alive && d < p.radius + 0.7 && c.age > 0.4 && p.hp < p.maxHp) {
          c.dead = true;
          p.heal(c.value);
          this.bus.emit({ type: 'appleEaten', x: c.pos.x, z: c.pos.z, hp: p.hp });
        }
        continue;
      }
      if (p.alive && d < p.radius + 0.55 && c.age > 0.2) {
        c.dead = true;
        p.bits += c.value;
        this.bus.emit({ type: 'bitCollected', x: c.pos.x, z: c.pos.z, value: c.value });
      }
    }
  }
}
