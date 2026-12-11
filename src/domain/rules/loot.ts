import type { EnemyId } from '../content/enemies';

/** Chance that a medic drops a healing apple. */
export const MEDIC_APPLE_CHANCE = 0.3;
/** Chance that any other regular enemy drops an apple while the player is hurt. */
export const WOUNDED_APPLE_CHANCE = 0.03;
/** At most this many uneaten apples lie on the floor at once. */
export const MAX_APPLES_ON_FLOOR = 1;
/** Seconds after an apple drops before the next random one may drop (floor bosses ignore it). */
export const APPLE_COOLDOWN = 25;

/** Whether a new random apple may drop now: one apple at a time, and not too often. */
export function appleAllowed(applesOnFloor: number, sinceLastApple: number, guaranteed: boolean): boolean {
  if (guaranteed) return true;
  return applesOnFloor < MAX_APPLES_ON_FLOOR && sinceLastApple >= APPLE_COOLDOWN;
}

/**
 * Probability that a dead enemy leaves a healing apple.
 * Medics carry them; floor bosses always drop one; anyone else only rarely,
 * and only when the player actually needs it. Party guests and the final boss never do.
 */
export function appleChance(enemy: EnemyId, aiKind: string, playerHurt: boolean): number {
  if (aiKind === 'miniboss') return 1;
  if (aiKind === 'boss' || aiKind === 'npc' || enemy === 'pinata' || enemy === 'goldPinata' || enemy === 'decoy') return 0;
  if (enemy === 'medic') return MEDIC_APPLE_CHANCE;
  return playerHurt ? WOUNDED_APPLE_CHANCE : 0;
}
