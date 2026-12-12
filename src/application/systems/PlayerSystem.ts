import { Projectile } from '../../domain/entities/Projectile';
import { angleDiff, damp, dist } from '../../domain/math/geometry';
import type { EventBus } from '../EventBus';
import type { GameWorld } from '../GameWorld';
import type { PlayerIntent } from '../PlayerIntent';
import type { CombatService } from './CombatService';

const BASE_SPEED = 9.5;
const DASH_SPEED = 38;
const DASH_TIME = 0.18;
const KICK_RANGE = 2.9;
/** A door can be kicked from this far, and crushes enemies this deep on its far side. */
const DOOR_REACH = 2.6;
const DOOR_CRUSH_DEPTH = 3.4;
const KICK_HALF_ARC = 1.05; // 60 degrees each side = 120 degree cone

/** Moves the player, fires weapons, dashes and kicks according to the intent. */
export class PlayerSystem {
  constructor(
    private readonly world: GameWorld,
    private readonly bus: EventBus,
    private readonly combat: CombatService,
  ) {}

  update(dt: number, intent: PlayerIntent): void {
    const { world } = this;
    const p = world.player;
    if (!p.alive) return;

    this.tickTimers(dt);
    p.aim = Math.atan2(intent.aimZ - p.pos.z, intent.aimX - p.pos.x);
    this.handleWeaponSwitching(intent);

    if (intent.dash && p.dashCooldown <= 0 && p.dashTime <= 0) this.startDash(intent);
    this.move(dt, intent);

    if (intent.fire && p.fireCooldown <= 0) this.fire();
    if (intent.kick && p.kickCooldown <= 0) this.kick();
  }

  private tickTimers(dt: number): void {
    const p = this.world.player;
    p.fireCooldown = Math.max(0, p.fireCooldown - dt);
    p.invulnerable = Math.max(0, p.invulnerable - dt);
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.kickCooldown = Math.max(0, p.kickCooldown - dt);
    p.kickAnim = Math.max(0, p.kickAnim - dt);
    p.muzzle = Math.max(0, p.muzzle - dt);
    for (const d of this.world.level.doors) d.slam = Math.max(0, d.slam - dt);
    for (const id of Object.keys(p.buffs) as Array<keyof typeof p.buffs>) {
      const left = (p.buffs[id] ?? 0) - dt;
      if (left <= 0) delete p.buffs[id];
      else p.buffs[id] = left;
    }
  }

  private handleWeaponSwitching(intent: PlayerIntent): void {
    const p = this.world.player;
    let changed = false;
    if (intent.weaponSlot !== null) changed = p.switchToSlot(intent.weaponSlot) || changed;
    if (intent.weaponCycle !== 0) changed = p.cycleWeapon(intent.weaponCycle) || changed;
    if (intent.swapWeapon) changed = p.swapToPrevious() || changed;
    if (changed) {
      p.fireCooldown = Math.max(p.fireCooldown, 0.08);
      this.bus.emit({ type: 'weaponChanged', weapon: p.current });
    }
  }

  private startDash(intent: PlayerIntent): void {
    const p = this.world.player;
    let dx = intent.moveX;
    let dz = intent.moveZ;
    if (dx === 0 && dz === 0) {
      dx = Math.cos(p.aim);
      dz = Math.sin(p.aim);
    }
    const len = Math.hypot(dx, dz) || 1;
    p.dashDir.x = dx / len;
    p.dashDir.z = dz / len;
    p.dashTime = DASH_TIME;
    p.dashCooldown = p.freeDash ? 0.15 : 1.2 * p.mods.dashCooldown;
    p.invulnerable = Math.max(p.invulnerable, 0.32);
    p.dashHits.clear();
    this.bus.emit({ type: 'dash', x: p.pos.x, z: p.pos.z, angle: Math.atan2(p.dashDir.z, p.dashDir.x) });
  }

  private move(dt: number, intent: PlayerIntent): void {
    const { world } = this;
    const p = world.player;

    if (p.dashTime > 0) {
      p.dashTime -= dt;
      p.vel.x = p.dashDir.x * DASH_SPEED;
      p.vel.z = p.dashDir.z * DASH_SPEED;
      if (p.mods.dashDamage) this.dashDamage();
    } else {
      const len = Math.hypot(intent.moveX, intent.moveZ);
      const speed = BASE_SPEED * p.moveSpeedMultiplier;
      const tx = len > 0 ? (intent.moveX / len) * speed : 0;
      const tz = len > 0 ? (intent.moveZ / len) * speed : 0;
      p.vel.x = damp(p.vel.x, tx, 16, dt);
      p.vel.z = damp(p.vel.z, tz, 16, dt);
    }
    const prevX = p.pos.x;
    const prevZ = p.pos.z;
    p.pos.x += p.vel.x * dt;
    p.pos.z += p.vel.z * dt;
    world.level.settleCircle(p.pos, { x: prevX, z: prevZ }, p.radius);
  }

  private dashDamage(): void {
    const p = this.world.player;
    for (const e of this.world.enemies) {
      if (!e.alive || p.dashHits.has(e.id)) continue;
      if (dist(p.pos.x, p.pos.z, e.pos.x, e.pos.z) < e.radius + p.radius + 0.5) {
        p.dashHits.add(e.id);
        this.combat.damageEnemy(e, 2 * p.damageMultiplier, { dirX: p.dashDir.x, dirZ: p.dashDir.z, knock: 10 });
      }
    }
  }

  private fire(): void {
    const { world } = this;
    const p = world.player;
    const w = p.weapon;
    const count = w.pellets + p.extraPellets;
    const fan = w.pellets === 1 && count > 1;

    for (let i = 0; i < count; i++) {
      let angle = p.aim + world.rng.range(-w.spread, w.spread);
      if (fan) angle += (i - (count - 1) / 2) * 0.24;
      const crit = world.rng.chance(p.mods.crit);
      const speed = w.speed * world.rng.range(0.94, 1.06);
      world.projectiles.push(
        new Projectile({
          id: world.newId(), owner: 'player',
          x: p.pos.x + Math.cos(p.aim) * 0.9, z: p.pos.z + Math.sin(p.aim) * 0.9,
          vx: Math.cos(angle) * speed, vz: Math.sin(angle) * speed,
          damage: p.bulletDamage * (crit ? 2.5 : 1), radius: w.size, life: w.life,
          color: w.color, pierce: w.pierce + p.pierceBonus, bounce: w.bounce + p.bounceBonus,
          explode: w.explode, knock: w.knock, crit, rainbow: w.rainbow ?? false, spin: w.spin ?? false,
          weapon: w.id,
        }),
      );
    }
    p.fireCooldown = p.fireInterval;
    p.muzzle = 0.08;
    p.vel.x -= Math.cos(p.aim) * w.recoil;
    p.vel.z -= Math.sin(p.aim) * w.recoil;
    this.bus.emit({ type: 'shot', weapon: w.id, x: p.pos.x, z: p.pos.z, angle: p.aim });
  }

  /**
   * Kicking a doorway slams its door open: everything within reach on the far side is crushed
   * and stunned (Hotline Miami style). Returns the number of enemies hit.
   */
  private slamDoor(): number {
    const { world } = this;
    const p = world.player;
    for (const door of world.level.doors) {
      if (!door.open) continue; // VIP doors are solid until their wing is cleared
      const b = door.box;
      const cx = (b.minX + b.maxX) / 2;
      const cz = (b.minZ + b.maxZ) / 2;
      const d = dist(p.pos.x, p.pos.z, cx, cz);
      if (d > DOOR_REACH || Math.abs(angleDiff(p.aim, Math.atan2(cz - p.pos.z, cx - p.pos.x))) > 1.15) continue;
      // normal across the wall, pointing away from the player
      const nx = door.wallAlongZ ? Math.sign(cx - p.pos.x) || 1 : 0;
      const nz = door.wallAlongZ ? 0 : Math.sign(cz - p.pos.z) || 1;
      const half = (door.wallAlongZ ? b.maxZ - b.minZ : b.maxX - b.minX) / 2;
      door.slam = 0.5;
      door.slamDir = door.wallAlongZ ? nx : nz;
      let hits = 0;
      for (const e of world.enemies) {
        if (!e.alive) continue;
        const rx = e.pos.x - cx;
        const rz = e.pos.z - cz;
        const across = rx * nx + rz * nz;
        const along = door.wallAlongZ ? Math.abs(rz) : Math.abs(rx);
        if (across < -0.4 || across > DOOR_CRUSH_DEPTH + e.radius || along > half + 1.4 + e.radius) continue;
        hits++;
        e.stun = Math.max(e.stun, 1.6);
        this.combat.damageEnemy(e, 5 * p.damageMultiplier, { dirX: nx, dirZ: nz, knock: 24 });
      }
      this.bus.emit({ type: 'doorSlam', id: door.id, x: cx, z: cz, hits });
      return hits;
    }
    return 0;
  }

  /** "Buck": a melee kick that damages enemies and reflects hostile bolts. */
  private kick(): void {
    const { world } = this;
    const p = world.player;
    p.kickCooldown = 0.7;
    p.kickAnim = 0.22;
    let hits = 0;

    for (const e of world.enemies) {
      if (!e.alive) continue;
      const dx = e.pos.x - p.pos.x;
      const dz = e.pos.z - p.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > KICK_RANGE + e.radius) continue;
      if (Math.abs(angleDiff(p.aim, Math.atan2(dz, dx))) > KICK_HALF_ARC && d > e.radius + 0.8) continue;
      hits++;
      this.combat.damageEnemy(e, 3 * p.damageMultiplier, { dirX: dx / (d || 1), dirZ: dz / (d || 1), knock: 18 });
    }

    hits += this.slamDoor();

    for (const b of world.projectiles) {
      if (b.owner !== 'enemy' || b.dead) continue;
      if (dist(p.pos.x, p.pos.z, b.pos.x, b.pos.z) > KICK_RANGE + 0.5) continue;
      b.owner = 'player';
      b.hitIds.clear();
      b.damage = 2 * p.damageMultiplier;
      b.life = 2;
      const speed = Math.hypot(b.vel.x, b.vel.z) * 1.5;
      b.vel.x = Math.cos(p.aim) * speed;
      b.vel.z = Math.sin(p.aim) * speed;
      this.bus.emit({ type: 'reflect', x: b.pos.x, z: b.pos.z });
    }
    this.bus.emit({ type: 'kick', x: p.pos.x, z: p.pos.z, angle: p.aim, hits });
  }
}
