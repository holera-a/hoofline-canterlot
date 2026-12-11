import type { EnemyId } from '../content/enemies';

/** Chance that a medic drops a healing apple. */
export const MEDIC_APPLE_CHANCE = 0.5;
/** Chance that any other regular enemy drops an apple while the player is hurt. */
export const WOUNDED_APPLE_CHANCE = 0.05;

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
