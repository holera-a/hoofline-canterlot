import { describe, expect, it } from 'vitest';
import { createRng } from '../src/domain/math/rng';
import { scaleBits } from '../src/domain/rules/economy';
import { DEFAULT_WEIGHTS, evaluateSpin, spinCost, spinReels } from '../src/domain/rules/slotmath';
import { buildCards } from '../src/domain/content/upgrades';
import { ComboTracker, gradeFloor } from '../src/domain/rules/scoring';
import { buyInCost } from '../src/domain/rules/buyIn';
import { Player } from '../src/domain/entities/Player';

const rng = createRng(1);

describe('evaluateSpin', () => {
  it('three equal symbols are a jackpot of that category', () => {
    expect(evaluateSpin(['apple', 'apple', 'apple'], rng)).toMatchObject({ kind: 'jackpot', tier: 3 });
  });
  it('two equal symbols are a pair', () => {
    const r = evaluateSpin(['gem', 'star', 'gem'], rng);
    expect(r).toMatchObject({ kind: 'pair', tier: 2 });
    expect(r.categories.filter((c) => c === 'gem')).toHaveLength(2);
  });
  it('all different symbols are mixed (tier 1)', () => {
    expect(evaluateSpin(['gem', 'star', 'apple'], rng)).toMatchObject({ kind: 'mixed', tier: 1 });
  });
  it('the crown is a wild card', () => {
    expect(evaluateSpin(['crown', 'shoe', 'shoe'], rng).kind).toBe('jackpot');
    expect(evaluateSpin(['crown', 'crown', 'gem'], rng).categories).toEqual(['gem', 'gem', 'gem']);
    expect(evaluateSpin(['crown', 'gem', 'star'], rng).kind).toBe('pair');
  });
  it('three crowns are the legendary alicorn jackpot', () => {
    const r = evaluateSpin(['crown', 'crown', 'crown'], rng);
    expect(r.kind).toBe('alicorn');
    expect(new Set(r.categories).size).toBe(3);
  });
});

describe('economy', () => {
  it('first casino spin is free, then every spin in the same visit is dearer than the last', () => {
    expect(spinCost(0)).toBe(0);
    expect(spinCost(1)).toBe(28);
    expect(spinCost(2)).toBe(36);
    expect(spinCost(3)).toBeGreaterThan(spinCost(2));
    expect(spinCost(9)).toBeGreaterThan(spinCost(5));
    expect(spinCost(1, 4)).toBeGreaterThan(spinCost(1, 1));
  });
  it('payouts are scaled down but never vanish for non-zero amounts on average', () => {
    expect(scaleBits(0, 0.1)).toBe(0);
    expect(scaleBits(10, 0.9)).toBe(5);
    expect(scaleBits(1, 0.2)).toBe(1);
    expect(scaleBits(1, 0.9)).toBe(0);
  });
  it('buy-in price grows with every buy-in', () => {
    expect(buyInCost(0)).toBe(35);
    expect(buyInCost(2)).toBeGreaterThan(buyInCost(1));
  });
  it('reel odds roughly follow the weights', () => {
    const r = createRng(7);
    let crowns = 0;
    const N = 20000;
    for (let i = 0; i < N; i++) crowns += spinReels(r).filter((s) => s === 'crown').length;
    const expected = DEFAULT_WEIGHTS.crown / Object.values(DEFAULT_WEIGHTS).reduce((a, b) => a + b, 0);
    expect(Math.abs(crowns / (N * 3) - expected)).toBeLessThan(0.015);
  });
});

describe('buildCards', () => {
  it('offers three distinct upgrades even for a jackpot of one category', () => {
    const cards = buildCards({ kind: 'jackpot', tier: 3, categories: ['shoe', 'shoe', 'shoe'] }, new Player(), createRng(3));
    expect(new Set(cards.map((c) => c.upgrade.id)).size).toBe(3);
    expect(cards.every((c) => c.cat === 'shoe')).toBe(true);
  });
  it('cards really change the player when applied', () => {
    const p = new Player();
    const cards = buildCards({ kind: 'jackpot', tier: 3, categories: ['shoe', 'shoe', 'shoe'] }, p, createRng(5));
    const power = cards.find((c) => c.upgrade.id === 'shoe_power');
    if (power) {
      power.upgrade.apply(p, power.value, createRng(1));
      expect(p.mods.damage).toBeGreaterThan(1);
    }
  });
});

describe('ComboTracker / grading', () => {
  it('multiplier grows every three kills and resets when the timer runs out', () => {
    const c = new ComboTracker();
    for (let i = 0; i < 3; i++) c.registerKill(100);
    expect(c.multiplier).toBe(2);
    expect(c.update(10)).toBe(true);
    expect(c.multiplier).toBe(1);
  });
  it('awards more points at higher multipliers', () => {
    const c = new ComboTracker();
    const first = c.registerKill(100);
    c.registerKill(100);
    c.registerKill(100);
    expect(c.registerKill(100)).toBeGreaterThan(first);
  });
  it('grades fast, flawless, high-combo floors with S', () => {
    expect(gradeFloor(30, 30, 0)).toBe('S');
    expect(gradeFloor(200, 2, 5)).toBe('D');
  });
});

describe('Player', () => {
  it('shield absorbs a hit before health is lost, then health, then death', () => {
    const p = new Player();
    p.shield = 1;
    expect(p.receiveHit()).toBe('shield');
    p.invulnerable = 0;
    expect(p.receiveHit()).toBe('hurt');
    p.invulnerable = 0;
    expect(p.receiveHit()).toBe('hurt');
    p.invulnerable = 0;
    expect(p.receiveHit()).toBe('dead');
  });
  it('switches only between owned weapons', () => {
    const p = new Player();
    expect(p.switchTo('shotgun')).toBe(false);
    p.unlockWeapon('shotgun');
    expect(p.switchTo('shotgun')).toBe(true);
    expect(p.swapToPrevious()).toBe(true);
    expect(p.current).toBe('horn');
  });
});
