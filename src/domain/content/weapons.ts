/**
 * Weapons are plain data. The Player and Projectile classes read these numbers,
 * so adding a new weapon never requires new game logic (Open/Closed principle).
 */
export type WeaponId = 'horn' | 'shotgun' | 'smg' | 'cannon' | 'shoe';

export interface WeaponDef {
  readonly id: WeaponId;
  readonly name: string;
  readonly lore: string;
  /** 0xRRGGBB neon colour used by the HUD and by bullets. */
  readonly color: number;
  /** Rainbow bullets cycle through all hues. */
  readonly rainbow?: boolean;
  /** Spinning disc instead of a bolt. */
  readonly spin?: boolean;
  /** Shots per second. */
  readonly rate: number;
  /** Damage per bullet / pellet. */
  readonly damage: number;
  /** Bullets per shot. */
  readonly pellets: number;
  /** Random angle added to each bullet (radians). */
  readonly spread: number;
  /** Bullet speed (units / second). */
  readonly speed: number;
  /** Bullet lifetime (seconds). */
  readonly life: number;
  /** Extra enemies a bullet can pass through. */
  readonly pierce: number;
  /** Wall ricochets. */
  readonly bounce: number;
  /** Explosion radius (0 = none). */
  readonly explode: number;
  /** Push-back on the shooter. */
  readonly recoil: number;
  /** Screen shake per shot (0..1). */
  readonly shake: number;
  /** Enemy knock-back strength. */
  readonly knock: number;
  /** Visual bullet size. */
  readonly size: number;
}

export const WEAPONS: Readonly<Record<WeaponId, WeaponDef>> = {
  horn: {
    id: 'horn', name: 'Horn Bolt', lore: 'Standard-issue unicorn magic. Never jams.',
    // slower, heavier bolts: every shot should feel like a punch (2 shots per second, a drone dies in one)
    color: 0x19f3ff, rate: 3.1, damage: 2, pellets: 1, spread: 0.02, speed: 50, life: 0.9,
    pierce: 0, bounce: 0, explode: 0, recoil: 2.2, shake: 0.3, knock: 7, size: 0.32,
  },
  shotgun: {
    id: 'shotgun', name: 'Applebuck Scattershot', lore: 'Sweet Apple Acres finest. Eight seeds per blast.',
    color: 0xff5a36, rate: 1.5, damage: 1, pellets: 8, spread: 0.3, speed: 34, life: 0.45,
    pierce: 0, bounce: 0, explode: 0, recoil: 5, shake: 0.35, knock: 9, size: 0.2,
  },
  smg: {
    id: 'smg', name: 'Sonic Rainboom SMG', lore: 'Spits a stream of rainbow at Mach 10.',
    color: 0xffffff, rainbow: true, rate: 13, damage: 0.7, pellets: 1, spread: 0.11, speed: 48, life: 0.8,
    pierce: 0, bounce: 0, explode: 0, recoil: 0.9, shake: 0.08, knock: 1.5, size: 0.18,
  },
  cannon: {
    id: 'cannon', name: 'Party Cannon', lore: "Pinkie's pride. Confetti is the shrapnel.",
    color: 0xff6ad5, rate: 1.1, damage: 3, pellets: 1, spread: 0.02, speed: 22, life: 1.6,
    pierce: 0, bounce: 0, explode: 3.4, recoil: 3, shake: 0.4, knock: 6, size: 0.45,
  },
  shoe: {
    id: 'shoe', name: 'Lucky Horseshoe', lore: 'Ricochets off walls. Luck is a skill.',
    color: 0xffd23f, spin: true, rate: 2.4, damage: 2, pellets: 1, spread: 0.02, speed: 30, life: 2.2,
    pierce: 99, bounce: 4, explode: 0, recoil: 0.8, shake: 0.15, knock: 4, size: 0.5,
  },
};

export const WEAPON_ORDER: readonly WeaponId[] = ['horn', 'shotgun', 'smg', 'cannon', 'shoe'];

/** Each weapon level gives +20 % damage and +10 % fire rate. */
export const weaponLevelDamage = (level: number): number => 1 + 0.2 * (level - 1);
export const weaponLevelRate = (level: number): number => 1 + 0.1 * (level - 1);
