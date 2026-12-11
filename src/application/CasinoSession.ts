import { type UpgradeCard, applyCard, buildCards } from '../domain/content/upgrades';
import type { Player } from '../domain/entities/Player';
import type { Rng } from '../domain/math/rng';
import {
  DEFAULT_WEIGHTS, type Reels, type SpinResult, type SymbolWeights, evaluateSpin, spinCost, spinReels,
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

  constructor(
    readonly player: Player,
    private readonly rng: Rng,
    private readonly bus: EventBus,
    private readonly firstVisit: boolean,
  ) {}

  get nextSpinCost(): number {
    return spinCost(this.spinsDone);
  }

  get canSpin(): boolean {
    return (this.phase === 'ready' || this.phase === 'choosing') && this.player.bits >= this.nextSpinCost;
  }

  /** Pulls the lever. Returns false if the player cannot afford it or it is not allowed now. */
  spin(): boolean {
    if (!this.canSpin) return false;
    const cost = this.nextSpinCost;
    this.player.bits -= cost;
    // On the very first visit stars are 3x more likely so the player gets a second weapon early.
    const weights: SymbolWeights = this.firstVisit ? { ...DEFAULT_WEIGHTS, star: DEFAULT_WEIGHTS.star * 3 } : DEFAULT_WEIGHTS;
    this.reels = spinReels(this.rng, weights);
    this.result = evaluateSpin(this.reels, this.rng);
    this.cards = buildCards(this.result, this.player, this.rng);
    this.spinsDone += 1;
    this.phase = 'spinning';
    this.bus.emit({ type: 'casinoSpin', reels: this.reels, result: this.result, cost });
    return true;
  }

  /** The view calls this when the reel animation has finished. */
  finishSpin(): void {
    if (this.phase === 'spinning') this.phase = 'choosing';
  }

  /** Picks one of the three cards and applies it permanently. */
  pick(index: number): boolean {
    if (this.phase !== 'choosing') return false;
    const card = this.cards[index];
    if (!card) return false;
    applyCard(card, this.player, this.rng);
    this.picked = card;
    this.phase = 'done';
    this.bus.emit({ type: 'cardPicked', title: card.title, tier: card.tier });
    return true;
  }
}
