/** What the player WANTS to do this frame, independent of keyboard, mouse or bot. */
export interface PlayerIntent {
  moveX: number;
  moveZ: number;
  /** World position being aimed at. */
  aimX: number;
  aimZ: number;
  fire: boolean;
  dash: boolean;
  kick: boolean;
  weaponSlot: number | null;
  weaponCycle: number;
  swapWeapon: boolean;
}

export const IDLE_INTENT: PlayerIntent = {
  moveX: 0, moveZ: 0, aimX: 0, aimZ: 1, fire: false, dash: false, kick: false,
  weaponSlot: null, weaponCycle: 0, swapWeapon: false,
};
