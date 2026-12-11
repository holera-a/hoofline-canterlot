import { weaponLevelDamage, weaponLevelRate } from '../content/weapons';
import type { Player } from '../entities/Player';

/**
 * How much stronger than a fresh pony the player hits (damage x fire rate x crits of the best
 * owned weapon level and the permanent upgrades). 1 = a new run.
 */
export function playerPower(player: Player): number {
  const level = Math.max(1, ...player.ownedWeapons().map((id) => player.weaponLevel(id)));
  const crit = 1 + Math.min(0.9, player.mods.crit) * 1.5;
  const base = 1 + 0.05 * 1.5;
  return (player.mods.damage * player.mods.fireRate * weaponLevelDamage(level) * weaponLevelRate(level) * crit) / base;
}

/**
 * Health multiplier for bosses: they grow with the player's power, so a well-upgraded run still
 * gets a real fight (about 60 % of the extra power is matched, capped at x3).
 */
export function bossHealthScale(player: Player): number {
  const power = playerPower(player);
  return Math.min(3, Math.max(1, 1 + (power - 1) * 0.6));
}
