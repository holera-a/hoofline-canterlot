import { Enemy } from '../../domain/entities/Enemy';
import { Pickup } from '../../domain/entities/Pickup';
import { Projectile } from '../../domain/entities/Projectile';
import { dist } from '../../domain/math/geometry';
import { appleAllowed, appleChance } from '../../domain/rules/loot';
import type { EventBus } from '../EventBus';
import { scaleBits } from '../../domain/rules/economy';
import type { GameWorld } from '../GameWorld';

export interface DamageOptions {
  crit?: boolean;
  /** Direction the hit came from (unit vector); used for knock-back and death debris. */
  dirX: number;
  dirZ: number;
  knock?: number;
  /** Bolts and pellets can be stopped by a shield; kicks, dashes and explosions cannot. */
  ranged?: boolean;
}

/**
 * Shared "things that hurt or kill" operations. Every system that deals damage
 * goes through here, so the rules (combo, drops, events) exist exactly once.
 */
export class CombatService {
  /** Called after every enemy kill (the Lucky Streak machine listens here). */
  onEnemyKilled: (enemy: Enemy) => void = () => {};
  /** World time of the last apple drop (the first one may drop at any time). */
  private lastApple = -Infinity;

  constructor(
    private readonly world: GameWorld,
    private readonly bus: EventBus,
  ) {}

  damageEnemy(enemy: Enemy, amount: number, opts: DamageOptions): boolean {
    if (!enemy.alive) return false;
    const ai = enemy.def.ai;
    if (opts.ranged && ai.kind === 'guard') {
      // the shield covers the front: a bolt travelling against the guard's facing is mostly stopped
      const f = enemy.facing;
      if (opts.dirX * f.x + opts.dirZ * f.z < -0.35) {
        amount *= ai.block;
        this.bus.emit({ type: 'impact', x: enemy.pos.x + f.x * 1.1, z: enemy.pos.z + f.z * 1.1, color: 0xffe08a, wall: false, shield: true });
      }
    }
    enemy.hp -= amount;
    enemy.flash = 0.12;
    const knock = opts.knock ?? 0;
    // the boss is far too heavy to be pushed around
    const weight = enemy.def.ai.kind === 'boss' ? 0 : enemy.def.ai.kind === 'miniboss' ? 0.12 : 1;
    enemy.knock.x += opts.dirX * knock * weight;
    enemy.knock.z += opts.dirZ * knock * weight;
    const killed = enemy.hp <= 0;
    this.bus.emit({
      type: 'enemyHit', enemy: enemy.def.id, x: enemy.pos.x, z: enemy.pos.z, dirX: opts.dirX, dirZ: opts.dirZ, damage: amount, crit: opts.crit ?? false, killed,
    });
    if (killed) this.killEnemy(enemy, opts.dirX, opts.dirZ, amount >= 2 || -enemy.hp >= 1.5);
    return killed;
  }

  private killEnemy(enemy: Enemy, dirX: number, dirZ: number, heavy: boolean): void {
    const { world } = this;
    const player = world.player;
    // a bomber that dies before its fuse burns down is defused
    for (let i = world.hazards.length - 1; i >= 0; i--) if (world.hazards[i]!.owner === enemy.id) world.hazards.splice(i, 1);
    const points = world.combo.registerKill(enemy.def.score, player.mods.comboWindow);
    world.kills += 1;
    this.bus.emit({
      type: 'enemyKilled', id: enemy.id, enemy: enemy.def.id, x: enemy.pos.x, z: enemy.pos.z, dirX, dirZ, heavy,
      points, combo: world.combo.count, multiplier: world.combo.multiplier,
    });
    const [lo, hi] = enemy.def.bits;
    this.dropBits(enemy.pos.x, enemy.pos.z, Math.round(world.rng.int(lo, hi) * player.mods.bits));
    const chance = appleChance(enemy.def.id, enemy.def.ai.kind, player.hp < player.maxHp);
    const onFloor = world.pickups.filter((c) => c.kind === 'apple' && !c.dead).length;
    if (chance > 0 && appleAllowed(onFloor, world.time - this.lastApple, chance >= 1) && world.rng.next() < chance) {
      this.lastApple = world.time;
      this.dropApple(enemy.pos.x, enemy.pos.z);
    }

    if (enemy === world.boss || enemy.def.id === 'discord') {
      // A boss falls: everything it summoned vanishes with it.
      world.boss = null;
      world.hazards.length = 0;
      world.pendingSpawns.length = 0;
      for (const other of world.enemies) {
        if (other !== enemy && other.alive) {
          other.hp = 0;
          this.bus.emit({
            type: 'enemyKilled', id: other.id, enemy: other.def.id, x: other.pos.x, z: other.pos.z, dirX: 0, dirZ: 0, heavy: true,
            points: 0, combo: world.combo.count, multiplier: world.combo.multiplier,
          });
        }
      }
      for (const b of world.projectiles) if (b.owner === 'enemy') b.dead = true;
    }
    this.onEnemyKilled(enemy);
  }

  /** A suicide attacker spends itself: no score, no loot, no combo (its fuse already did the damage). */
  vanish(enemy: Enemy): void {
    if (!enemy.alive) return;
    enemy.hp = 0;
    this.bus.emit({
      type: 'enemyKilled', id: enemy.id, enemy: enemy.def.id, x: enemy.pos.x, z: enemy.pos.z, dirX: 0, dirZ: 0, heavy: true,
      points: 0, combo: this.world.combo.count, multiplier: this.world.combo.multiplier,
    });
  }

  /** Drops a healing apple that rolls a little away from the body. */
  dropApple(x: number, z: number): void {
    const a = this.world.rng.range(0, Math.PI * 2);
    this.world.pickups.push(new Pickup(this.world.newId(), x, z, Math.cos(a) * 2.5, Math.sin(a) * 2.5, 1, 'apple'));
    this.bus.emit({ type: 'appleDropped', x, z });
  }

  /** Spawns coins; big amounts are split into at most 10 coins of higher value. */
  dropBits(x: number, z: number, total: number): void {
    // a position-based roll keeps the world's random stream untouched
    const roll = Math.abs(Math.sin(x * 12.9898 + z * 78.233 + total) * 43758.5453) % 1;
    total = scaleBits(total, roll);
    if (total <= 0) return;
    const coins = Math.min(total, 10);
    const base = Math.floor(total / coins);
    let extra = total - base * coins;
    for (let i = 0; i < coins; i++) {
      const value = base + (extra > 0 ? 1 : 0);
      if (extra > 0) extra--;
      const a = this.world.rng.range(0, Math.PI * 2);
      const s = this.world.rng.range(2, 7);
      this.world.pickups.push(new Pickup(this.world.newId(), x, z, Math.cos(a) * s, Math.sin(a) * s, value));
    }
  }

  /** Player-owned explosion: damages every enemy in range. */
  explode(x: number, z: number, radius: number, damage: number, knock: number, color: number): void {
    this.bus.emit({ type: 'explosion', x, z, radius, color, hostile: false });
    for (const e of this.world.enemies) {
      if (!e.alive) continue;
      const d = dist(x, z, e.pos.x, e.pos.z);
      if (d > radius + e.radius) continue;
      const len = d || 1;
      this.damageEnemy(e, damage, { dirX: (e.pos.x - x) / len, dirZ: (e.pos.z - z) / len, knock });
    }
  }

  /** An enemy (or hazard) touches the player. Handles shield, health, death and events. */
  hurtPlayer(fromX: number, fromZ: number): void {
    const { world } = this;
    if (world.godMode || world.phase === 'dead') return;
    const player = world.player;
    const outcome = player.receiveHit();
    if (outcome === 'ignored') return;

    const d = dist(fromX, fromZ, player.pos.x, player.pos.z) || 1;
    player.vel.x += ((player.pos.x - fromX) / d) * 12;
    player.vel.z += ((player.pos.z - fromZ) / d) * 12;

    if (outcome === 'shield') {
      this.bus.emit({ type: 'shieldBlocked', x: player.pos.x, z: player.pos.z });
      return;
    }
    world.damageTaken += 1;
    if (world.combo.count > 0) {
      world.combo.reset();
      this.bus.emit({ type: 'comboBroken' });
    }
    this.bus.emit({ type: 'playerHurt', x: player.pos.x, z: player.pos.z, hp: player.hp });
    if (outcome === 'dead') {
      world.phase = 'dead';
      this.bus.emit({ type: 'playerDied', x: player.pos.x, z: player.pos.z });
    }
  }

  /** Fires a hostile bolt (mage bursts, boss patterns). */
  spawnEnemyBolt(x: number, z: number, angle: number, speed: number, color = 0x7dff6b, life = 4): void {
    const world = this.world;
    world.projectiles.push(
      new Projectile({
        id: world.newId(), owner: 'enemy', x, z, vx: Math.cos(angle) * speed, vz: Math.sin(angle) * speed,
        damage: 1, radius: 0.32, life, color,
      }),
    );
    this.bus.emit({ type: 'enemyShot', x, z });
  }
}
