/**
 * Upgrade pool for the casino. A slot result chooses a CATEGORY (symbol) and a
 * TIER (1..3; tier 4 = alicorn jackpot, which uses tier-3 values + a bits bonus).
 * Each upgrade has three values (one per tier) and an `apply` function.
 */
import type { Player } from '../entities/Player';
import type { Rng } from '../math/rng';
import type { CategoryId, SpinResult } from '../rules/slotmath';
import { WEAPON_ORDER } from './weapons';
import { formatTemplate } from '../i18n/format';
import { msg, type Msg } from '../i18n/msg';

export interface UpgradeDef {
  readonly id: string;
  readonly cat: CategoryId;
  readonly name: string;
  /** One value per tier (common / rare / epic). */
  readonly values: readonly [number, number, number];
  /**
   * English description template (see domain/i18n/format): `{v}` is the value, `{pct}` the value as
   * a percentage, `{v|one|other}` agrees with the value. Translations live in the dictionaries
   * under `upgrade.<id>.text` (and `.alt`).
   */
  readonly text: string;
  /** Different wording for some values (e.g. "heal to full"). */
  readonly alt?: { readonly when: (value: number) => boolean; readonly text: string };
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
  /** English title and description (logs, tests); the UI shows `titleMsg` / `textMsg`. */
  readonly title: string;
  readonly text: string;
  readonly titleMsg: Msg;
  readonly textMsg: Msg;
}

/** The translatable description of an upgrade at a given value. */
export function upgradeText(u: UpgradeDef, value: number): Msg {
  const alt = u.alt?.when(value) ?? false;
  return msg(`upgrade.${u.id}.${alt ? 'alt' : 'text'}`, { v: value, pct: `${Math.round(value * 100)}%` });
}

/** English text of an upgrade (the dictionaries use the same template for `en`). */
export function upgradeTextEn(u: UpgradeDef, value: number): string {
  const m = upgradeText(u, value);
  return formatTemplate(u.alt?.when(value) ? u.alt.text : u.text, m.params, 'en');
}


export const UPGRADES: readonly UpgradeDef[] = [
  // ---------------------------------------------------------------- APPLE
  {
    id: 'apple_snack', cat: 'apple', name: 'Fresh Apple', values: [1, 2, 99],
    text: 'Heal {v} {v|apple|apples}', alt: { when: (v) => v >= 99, text: 'Heal to full health' },
    apply: (p, v) => p.heal(v),
  },
  {
    id: 'apple_hearty', cat: 'apple', name: 'Hearty Hooves', values: [1, 1, 2],
    text: '+{v} max health and heal it',
    apply: (p, v) => { p.maxHp += v; p.heal(v); },
  },
  {
    id: 'apple_shield', cat: 'apple', name: 'Zap Apple Jam Shield', values: [1, 2, 3],
    text: '+{v} {v|shield charge|shield charges} every floor (blocks a hit)',
    apply: (p, v) => { p.mods.shieldMax += v; p.shield += v; },
  },
  // ----------------------------------------------------------------- SHOE
  {
    id: 'shoe_power', cat: 'shoe', name: 'Lucky Horseshoes', values: [0.2, 0.4, 0.8],
    text: '+{pct} damage',
    apply: (p, v) => { p.mods.damage += v; },
  },
  {
    id: 'shoe_pierce', cat: 'shoe', name: 'Piercing Gaze', values: [1, 2, 3],
    text: 'Bullets pierce {v} extra {v|enemy|enemies}',
    apply: (p, v) => { p.mods.pierce += v; },
  },
  {
    id: 'shoe_ricochet', cat: 'shoe', name: 'Bounce House', values: [1, 2, 3],
    text: 'Bullets ricochet {v} {v|time|times} off walls',
    apply: (p, v) => { p.mods.bounce += v; },
  },
  {
    id: 'shoe_crit', cat: 'shoe', name: "Trixie's Trick Shot", values: [0.1, 0.2, 0.35],
    text: '+{pct} crit chance (crits deal x2.5)',
    apply: (p, v) => { p.mods.crit += v; },
  },
  // -------------------------------------------------------------- RAINBOW
  {
    id: 'rb_rate', cat: 'rainbow', name: 'Rainbow Reload', values: [0.15, 0.3, 0.55],
    text: '+{pct} fire rate',
    apply: (p, v) => { p.mods.fireRate += v; },
  },
  {
    id: 'rb_hooves', cat: 'rainbow', name: 'Swift Hooves', values: [0.08, 0.16, 0.28],
    text: '+{pct} move speed',
    apply: (p, v) => { p.mods.moveSpeed += v; },
  },
  {
    id: 'rb_dash', cat: 'rainbow', name: 'Sonic Rainboom', values: [0.2, 0.4, 0.6],
    text: 'Dash recharges {pct} faster', alt: { when: (v) => v >= 0.4, text: 'Dash recharges {pct} faster and hurts enemies' },
    apply: (p, v) => { p.mods.dashCooldown *= 1 - v; if (v >= 0.4) p.mods.dashDamage = true; },
  },
  // ------------------------------------------------------------------ GEM
  {
    id: 'gem_magnet', cat: 'gem', name: 'Gem Magnet', values: [0.5, 1, 2],
    text: '+{pct} bit pick-up range',
    apply: (p, v) => { p.mods.magnet += v; },
  },
  {
    id: 'gem_bits', cat: 'gem', name: 'Bit Mine', values: [0.25, 0.5, 1],
    text: '+{pct} bits from kills',
    apply: (p, v) => { p.mods.bits += v; },
  },
  {
    id: 'gem_combo', cat: 'gem', name: 'Combo Keeper', values: [0.5, 1, 1.5],
    text: '+{v}s combo timer',
    apply: (p, v) => { p.mods.comboWindow += v; },
  },
  {
    id: 'gem_payout', cat: 'gem', name: 'Instant Payout', values: [40, 90, 200],
    text: 'Receive {v} bits right now',
    apply: (p, v) => { p.bits += v; },
  },
  // ----------------------------------------------------------------- STAR
  {
    id: 'star_unlock', cat: 'star', name: 'Cutie Mark Crate', values: [1, 1, 1],
    text: 'Unlock a random new weapon',
    available: (p) => WEAPON_ORDER.some((id) => !p.hasWeapon(id)),
    apply: (p, _v, rng) => {
      const locked = WEAPON_ORDER.filter((id) => !p.hasWeapon(id));
      if (locked.length) p.unlockWeapon(rng.pick(locked), true);
    },
  },
  {
    id: 'star_tune', cat: 'star', name: 'Weapon Tuning', values: [1, 1, 2],
    text: 'Current weapon +{v} {v|level|levels} (+20% damage, +10% fire rate each)',
    apply: (p, v) => p.levelUpWeapon(p.current, v),
  },
  {
    id: 'star_mastery', cat: 'star', name: 'Cutie Mark Mastery', values: [1, 1, 2],
    text: 'ALL weapons +{v} {v|level|levels}',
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
    return {
      upgrade, value, tier: result.tier, cat, title: upgrade.name, text: upgradeTextEn(upgrade, value),
      titleMsg: msg(`upgrade.${upgrade.id}.name`), textMsg: upgradeText(upgrade, value),
    };
  });
}

/** Applies a chosen card to the player. Tier 4 also pays a bits bonus. */
export function applyCard(card: UpgradeCard, player: Player, rng: Rng): void {
  card.upgrade.apply(player, card.value, rng);
  if (card.tier >= 4) player.bits += 150;
}
