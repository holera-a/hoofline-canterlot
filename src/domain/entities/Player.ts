import { WEAPONS, WEAPON_ORDER, type WeaponDef, type WeaponId, weaponLevelDamage, weaponLevelRate } from '../content/weapons';
import type { BuffId } from '../content/buffs';
import type { Vec2 } from '../math/geometry';

/** Permanent modifiers collected from casino upgrades. 1 = unchanged. */
export interface PlayerMods {
  damage: number;
  fireRate: number;
  moveSpeed: number;
  crit: number;
  pierce: number;
  bounce: number;
  magnet: number;
  bits: number;
  comboWindow: number;
  dashCooldown: number;
  dashDamage: boolean;
  shieldMax: number;
}

export const createDefaultMods = (): PlayerMods => ({
  damage: 1, fireRate: 1, moveSpeed: 1, crit: 0.05, pierce: 0, bounce: 0, magnet: 1,
  bits: 1, comboWindow: 0, dashCooldown: 1, dashDamage: false, shieldMax: 0,
});

/** Outcome of an incoming hit, see Player.receiveHit. */
export type HitOutcome = 'ignored' | 'shield' | 'hurt' | 'dead';

/**
 * The player's STATE and the rules that only concern the player itself
 * (weapons, buffs, health). Per-frame behaviour lives in application/systems.
 */
export class Player {
  readonly pos: Vec2 = { x: 0, z: 0 };
  readonly vel: Vec2 = { x: 0, z: 0 };
  readonly dashDir: Vec2 = { x: 1, z: 0 };
  readonly radius = 0.5;
  aim = 0;

  hp = 3;
  maxHp = 3;
  shield = 0;
  bits = 0;
  /** Passive item: the Blueprint shows enemies behind walls (as blips and on the minimap). */
  hasBlueprint = false;
  blueprintOn = true;
  readonly mods: PlayerMods = createDefaultMods();

  // --- timers (seconds) ---
  fireCooldown = 0;
  invulnerable = 0;
  dashTime = 0;
  dashCooldown = 0;
  kickCooldown = 0;
  kickAnim = 0;
  /** Seconds of "fire recoil" visual pulse. */
  muzzle = 0;
  readonly dashHits = new Set<number>();

  // --- weapons ---
  private readonly levels = new Map<WeaponId, number>([['horn', 1]]);
  current: WeaponId = 'horn';
  previous: WeaponId = 'horn';

  /** Remaining seconds per active temporary buff. */
  readonly buffs: Partial<Record<BuffId, number>> = {};

  get alive(): boolean {
    return this.hp > 0;
  }

  get weapon(): WeaponDef {
    return WEAPONS[this.current];
  }

  // ------------------------------------------------------------ weapons
  hasWeapon(id: WeaponId): boolean {
    return this.levels.has(id);
  }

  weaponLevel(id: WeaponId): number {
    return this.levels.get(id) ?? 0;
  }

  /** Owned weapons in HUD order. */
  ownedWeapons(): WeaponId[] {
    return WEAPON_ORDER.filter((id) => this.levels.has(id));
  }

  unlockWeapon(id: WeaponId, equip = false): void {
    if (!this.levels.has(id)) this.levels.set(id, 1);
    if (equip) this.switchTo(id);
  }

  levelUpWeapon(id: WeaponId, amount = 1): void {
    const level = this.levels.get(id);
    if (level !== undefined) this.levels.set(id, level + amount);
  }

  /** Returns true if the weapon actually changed. */
  switchTo(id: WeaponId): boolean {
    if (!this.levels.has(id) || id === this.current) return false;
    this.previous = this.current;
    this.current = id;
    return true;
  }

  /** Switch to the n-th owned weapon (0-based). */
  switchToSlot(slot: number): boolean {
    const id = this.ownedWeapons()[slot];
    return id ? this.switchTo(id) : false;
  }

  /** Mouse wheel: +1 next, -1 previous. */
  cycleWeapon(direction: number): boolean {
    const owned = this.ownedWeapons();
    if (owned.length < 2) return false;
    const i = owned.indexOf(this.current);
    const next = owned[(i + direction + owned.length) % owned.length]!;
    return this.switchTo(next);
  }

  swapToPrevious(): boolean {
    return this.switchTo(this.previous);
  }

  // ------------------------------------------------------- derived stats
  hasBuff(id: BuffId): boolean {
    return (this.buffs[id] ?? 0) > 0;
  }

  grantBuff(id: BuffId, seconds: number): void {
    this.buffs[id] = Math.max(this.buffs[id] ?? 0, seconds);
  }

  get invincible(): boolean {
    return this.hasBuff('alicorn');
  }

  get damageMultiplier(): number {
    return this.mods.damage * (this.hasBuff('fury') ? 2 : 1) * (this.hasBuff('alicorn') ? 2.5 : 1);
  }

  get fireRateMultiplier(): number {
    return (
      this.mods.fireRate *
      (this.hasBuff('warm') ? 1.25 : 1) *
      (this.hasBuff('rainboom') ? 1.8 : 1) *
      (this.hasBuff('alicorn') ? 1.5 : 1)
    );
  }

  get moveSpeedMultiplier(): number {
    return this.mods.moveSpeed * (this.hasBuff('rainboom') ? 1.3 : 1) * (this.hasBuff('alicorn') ? 1.3 : 1);
  }

  get pierceBonus(): number {
    return this.mods.pierce + (this.hasBuff('fury') ? 2 : 0);
  }

  get bounceBonus(): number {
    return this.mods.bounce + (this.hasBuff('fury') ? 2 : 0);
  }

  /** Extra bullets fired in a fan on every shot. */
  get extraPellets(): number {
    return this.hasBuff('doubleTrouble') || this.hasBuff('alicorn') ? 2 : 0;
  }

  get freeDash(): boolean {
    return this.hasBuff('rainboom') || this.hasBuff('alicorn');
  }

  /** Damage of one bullet of the current weapon, before the crit roll. */
  get bulletDamage(): number {
    return this.weapon.damage * weaponLevelDamage(this.weaponLevel(this.current)) * this.damageMultiplier;
  }

  /** Seconds between two shots of the current weapon. */
  get fireInterval(): number {
    return 1 / (this.weapon.rate * weaponLevelRate(this.weaponLevel(this.current)) * this.fireRateMultiplier);
  }

  // ------------------------------------------------------------- health
  heal(amount: number): void {
    this.hp = Math.min(this.maxHp, this.hp + amount);
  }

  /** Applies an incoming hit: invulnerability frames, shield, then health. */
  receiveHit(): HitOutcome {
    if (this.invulnerable > 0 || this.invincible || !this.alive) return 'ignored';
    if (this.shield > 0) {
      this.shield -= 1;
      this.invulnerable = 0.7;
      return 'shield';
    }
    this.hp -= 1;
    this.invulnerable = 0.9;
    return this.hp <= 0 ? 'dead' : 'hurt';
  }

  /** Called when a new level starts. */
  startLevel(): void {
    this.shield = this.mods.shieldMax;
    this.invulnerable = 1.5;
    this.vel.x = this.vel.z = 0;
    this.dashTime = 0;
    this.fireCooldown = 0;
  }
}
