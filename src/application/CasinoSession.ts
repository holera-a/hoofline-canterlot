import { type UpgradeCard, applyCard, buildCards } from '../domain/content/upgrades';
import type { Player } from '../domain/entities/Player';
import type { Rng } from '../domain/math/rng';
import {
  DEFAULT_WEIGHTS, HOLD_FEE, MAX_HELD, type Reels, type SpinResult, type SymbolWeights, evaluateSpin, spinCost, spinReels,
} from '../domain/rules/slotmath';
import type { EventBus } from './EventBus';

export type CasinoPhase = 'ready' | 'spinning' | 'choosing' | 'done';

/**
 * One visit to the Cashier's Cage (the slot machine between levels).
 * The first spin is free; every further spin costs bits and DISCARDS the
 * current cards - you gamble for a better tier. Pick one card to leave.
 * This class holds only rules; the DOM animation lives in the presentation layer.
 */
export class CasinoSession {
  phase: CasinoPhase = 'ready';
  spinsDone = 0;
  reels: Reels | null = null;
  result: SpinResult | null = null;
  cards: UpgradeCard[] = [];
  picked: UpgradeCard | null = null;
  /** Reels locked for the next re-spin (they keep their symbol, for a fee). */
  held: [boolean, boolean, boolean] = [false, false, false];
  /** Which reels were held during the last spin (the view does not animate those). */
  lastHeld: [boolean, boolean, boolean] = [false, false, false];

  constructor(
    readonly player: Player,
    private readonly rng: Rng,
    private readonly bus: EventBus,
    private readonly firstVisit: boolean,
    /** Level the player just finished (1-based); scales the price of the second prize. */
    private readonly floor = 1,
  ) {}

  get nextSpinCost(): number {
    return spinCost(this.spinsDone);
  }

  get heldCount(): number {
    return this.held.filter(Boolean).length;
  }

  /** Spin price plus the hold fee for every locked reel. */
  get totalSpinCost(): number {
    return this.nextSpinCost + this.heldCount * HOLD_FEE;
  }

  get canSpin(): boolean {
    return (this.phase === 'ready' || this.phase === 'choosing') && this.player.bits >= this.totalSpinCost;
  }

  /** Locks or unlocks a reel before a re-spin. Only possible while choosing cards. */
  toggleHold(index: number): boolean {
    if (this.phase !== 'choosing' || index < 0 || index > 2) return false;
    if (!this.held[index] && this.heldCount >= MAX_HELD) return false;
    this.held[index] = !this.held[index];
    return true;
  }

  /** Upgrades taken during this visit (the first pick plus the optional second prize). */
  prizes: UpgradeCard[] = [];
  /** True once the paid second prize has been bought. */
  bonusTaken = false;

  /** Price of the second prize: grows with the floor so it stays a real decision. */
  get bonusCost(): number {
    return 20 + this.floor * 6;
  }

  get canBonus(): boolean {
    return this.phase === 'done' && !this.bonusTaken && this.player.bits >= this.bonusCost;
  }

  /**
   * After picking an upgrade you may pay for a SECOND PRIZE: a whole new spin and a new pick,
   * while the first upgrade stays yours.
   */
  buyBonus(): boolean {
    if (!this.canBonus) return false;
    const cost = this.bonusCost;
    this.player.bits -= cost;
    this.bonusTaken = true;
    this.picked = null;
    this.held = [false, false, false];
    this.lastHeld = [false, false, false];
    this.roll(cost, null);
    return true;
  }

  /** Pulls the lever. Returns false if the player cannot afford it or it is not allowed now. */
  spin(): boolean {
    if (!this.canSpin) return false;
    const cost = this.totalSpinCost;
    this.player.bits -= cost;
    return this.roll(cost, this.phase === 'choosing' ? this.reels : null);
  }

  private roll(cost: number, keepFrom: Reels | null): boolean {
    const keep = keepFrom;
    this.lastHeld = [...this.held];
    // On the very first visit stars are 3x more likely so the player gets a second weapon early.
    const weights: SymbolWeights = this.firstVisit ? { ...DEFAULT_WEIGHTS, star: DEFAULT_WEIGHTS.star * 3 } : DEFAULT_WEIGHTS;
    this.reels = spinReels(this.rng, weights, keep, this.held);
    this.held = [false, false, false];
    this.result = evaluateSpin(this.reels, this.rng);
    this.cards = buildCards(this.result, this.player, this.rng);
    this.spinsDone += 1;
    this.phase = 'spinning';
    this.bus.emit({ type: 'casinoSpin', reels: this.reels, result: this.result, cost, held: [...this.lastHeld] });
    return true;
  }

  /** The view calls this when the reel animation has finished. */
  finishSpin(): void {
    if (this.phase !== 'spinning') return;
    this.phase = 'choosing';
    this.bus.emit({ type: 'casinoResult', kind: this.result!.kind, tier: this.result!.tier });
  }

  /** The view tells the session that reel `index` has come to rest (announced for sound and effects). */
  reelStopped(index: number): void {
    if (this.phase !== 'spinning' || !this.reels) return;
    this.bus.emit({ type: 'casinoReelStopped', index, symbol: this.reels[index]!, last: index === 2 });
  }

  /** Picks one of the three cards and applies it permanently. */
  pick(index: number): boolean {
    if (this.phase !== 'choosing') return false;
    const card = this.cards[index];
    if (!card) return false;
    applyCard(card, this.player, this.rng);
    this.picked = card;
    this.prizes.push(card);
    this.phase = 'done';
    this.bus.emit({ type: 'cardPicked', title: card.title, tier: card.tier });
    return true;
  }
}
