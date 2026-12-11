/**
 * "Buy-in": when the player dies they may pay bits (casino chips!) to respawn
 * at the last checkpoint. The price grows with every buy-in of the run.
 */
export const buyInCost = (buyInsSoFar: number): number => Math.round(50 * 1.8 ** buyInsSoFar);

export const canBuyIn = (bits: number, buyInsSoFar: number): boolean => bits >= buyInCost(buyInsSoFar);
