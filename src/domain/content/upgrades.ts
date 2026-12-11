/**
 * Upgrade pool for the casino. A slot result chooses a CATEGORY (symbol) and a
 * TIER (1..3; tier 4 = alicorn jackpot, which uses tier-3 values + a bits bonus).
 * Each upgrade has three values (one per tier) and an `apply` function.
 */
import type { Player } from '../entities/Player';
import type { Rng } from '../math/rng';
import type { CategoryId, SpinResult } from '../rules/slotmath';
import { WEAPON_ORDER } from './weapons';

export interface UpgradeDef {
  readonly id: string;
  readonly cat: CategoryId;
  readonly name: string;
  /** One value per tier (common / rare / epic). */
  readonly values: readonly [number, number, number];
  readonly text: (value: number) => string;
  readonly apply: (player: Player, value: number, rng: Rng) => void;
  /** Hide the upgrade when it makes no sense right now. */
  readonly available?: (player: Player) => boolean;
}

/** One of the three cards offered after a spin. */
export interface UpgradeCard {
  readonly upgrade: UpgradeDef;
  readonly value: number;
  readonly tier: number;
  readonly cat: CategoryId;
  readonly title: string;
  readonly text: string;
}

const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;
const pct = (v: number): string => `${Math.round(v * 100)}%`;

export const UPGRADES: readonly UpgradeDef[] = [
  // ---------------------------------------------------------------- APPLE
  {
    id: 'apple_snack', cat: 'apple', name: 'Fresh Apple', values: [1, 2, 99],
    text: (v) => (v >= 99 ? 'Heal to full health' : `Heal ${plural(v, 'apple')}`),
    apply: (p, v) => p.heal(v),
  },
  {
    id: 'apple_hearty', cat: 'apple', name: 'Hearty Hooves', values: [1, 1, 2],
    text: (v) => `+${v} max health and heal it`,
    apply: (p, v) => { p.maxHp += v; p.heal(v); },
  },
  {
    id: 'apple_shield', cat: 'apple', name: 'Zap Apple Jam Shield', values: [1, 2, 3],
    text: (v) => `+${plural(v, 'shield charge')} every floor (blocks a hit)`,
    apply: (p, v) => { p.mods.shieldMax += v; p.shield += v; },
  },
  // ----------------------------------------------------------------- SHOE
  {
    id: 'shoe_power', cat: 'shoe', name: 'Lucky Horseshoes', values: [0.2, 0.4, 0.8],
    text: (v) => `+${pct(v)} damage`,
    apply: (p, v) => { p.mods.damage += v; },
  },
  {
    id: 'shoe_pierce', cat: 'shoe', name: 'Piercing Gaze', values: [1, 2, 3],
    text: (v) => `Bullets pierce ${v} extra enem${v === 1 ? 'y' : 'ies'}`,
    apply: (p, v) => { p.mods.pierce += v; },
  },
  {
    id: 'shoe_ricochet', cat: 'shoe', name: 'Bounce House', values: [1, 2, 3],
    text: (v) => `Bullets ricochet ${plural(v, 'time')} off walls`,
    apply: (p, v) => { p.mods.bounce += v; },
  },
  {
    id: 'shoe_crit', cat: 'shoe', name: "Trixie's Trick Shot", values: [0.1, 0.2, 0.35],
    text: (v) => `+${pct(v)} crit chance (crits deal x2.5)`,
    apply: (p, v) => { p.mods.crit += v; },
  },
  // -------------------------------------------------------------- RAINBOW
  {
    id: 'rb_rate', cat: 'rainbow', name: 'Rainbow Reload', values: [0.15, 0.3, 0.55],
    text: (v) => `+${pct(v)} fire rate`,
    apply: (p, v) => { p.mods.fireRate += v; },
  },
  {
    id: 'rb_hooves', cat: 'rainbow', name: 'Swift Hooves', values: [0.08, 0.16, 0.28],
    text: (v) => `+${pct(v)} move speed`,
    apply: (p, v) => { p.mods.moveSpeed += v; },
  },
  {
    id: 'rb_dash', cat: 'rainbow', name: 'Sonic Rainboom', values: [0.2, 0.4, 0.6],
    text: (v) => `Dash recharges ${pct(v)} faster${v >= 0.4 ? ' and hurts enemies' : ''}`,
    apply: (p, v) => { p.mods.dashCooldown *= 1 - v; if (v >= 0.4) p.mods.dashDamage = true; },
  },
  // ------------------------------------------------------------------ GEM
  {
    id: 'gem_magnet', cat: 'gem', name: 'Gem Magnet', values: [0.5, 1, 2],
    text: (v) => `+${pct(v)} bit pick-up range`,
    apply: (p, v) => { p.mods.magnet += v; },
  },
  {
    id: 'gem_bits', cat: 'gem', name: 'Bit Mine', values: [0.25, 0.5, 1],
    text: (v) => `+${pct(v)} bits from kills`,
    apply: (p, v) => { p.mods.bits += v; },
  },
  {
    id: 'gem_combo', cat: 'gem', name: 'Combo Keeper', values: [0.5, 1, 1.5],
    text: (v) => `+${v}s combo timer`,
    apply: (p, v) => { p.mods.comboWindow += v; },
  },
  {
    id: 'gem_payout', cat: 'gem', name: 'Instant Payout', values: [40, 90, 200],
    text: (v) => `Receive ${v} bits right now`,
    apply: (p, v) => { p.bits += v; },
  },
  // ----------------------------------------------------------------- STAR
  {
    id: 'star_unlock', cat: 'star', name: 'Cutie Mark Crate', values: [1, 1, 1],
    text: () => 'Unlock a random new weapon',
    available: (p) => WEAPON_ORDER.some((id) => !p.hasWeapon(id)),
    apply: (p, _v, rng) => {
      const locked = WEAPON_ORDER.filter((id) => !p.hasWeapon(id));
      if (locked.length) p.unlockWeapon(rng.pick(locked), true);
    },
  },
  {
    id: 'star_tune', cat: 'star', name: 'Weapon Tuning', values: [1, 1, 2],
    text: (v) => `Current weapon +${plural(v, 'level')} (+20% damage, +10% fire rate each)`,
    apply: (p, v) => p.levelUpWeapon(p.current, v),
  },
  {
    id: 'star_mastery', cat: 'star', name: 'Cutie Mark Mastery', values: [1, 1, 2],
    text: (v) => `ALL weapons +${plural(v, 'level')}`,
    apply: (p, v) => { for (const id of p.ownedWeapons()) p.levelUpWeapon(id, v); },
  },
];

export const TIER_NAMES = ['', 'COMMON', 'RARE', 'EPIC', 'LEGENDARY'] as const;

/** Builds the three cards for a slot result (three DISTINCT upgrades when possible). */
export function buildCards(result: SpinResult, player: Player, rng: Rng): UpgradeCard[] {
  const used = new Set<string>();
  const valueTier = Math.min(result.tier, 3) - 1;

  return result.categories.map((cat) => {
    const pool = UPGRADES.filter((u) => u.cat === cat && !used.has(u.id) && (!u.available || u.available(player)));
    // If everything of this category was already offered, allow repeats.
    const source = pool.length ? pool : UPGRADES.filter((u) => u.cat === cat);
    const upgrade = rng.pick(source);
    used.add(upgrade.id);
    const value = upgrade.values[valueTier]!;
    return { upgrade, value, tier: result.tier, cat, title: upgrade.name, text: upgrade.text(value) };
  });
}

/** Applies a chosen card to the player. Tier 4 also pays a bits bonus. */
export function applyCard(card: UpgradeCard, player: Player, rng: Rng): void {
  card.upgrade.apply(player, card.value, rng);
  if (card.tier >= 4) player.bits += 150;
}
