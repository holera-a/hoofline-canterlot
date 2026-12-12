import { describe, expect, it } from 'vitest';
import { clutterFor, flyCount, insideFurniture, lampFlicker, LOOSE_ON_FLOOR, roachCount } from '../src/domain/content/homeClutter';
import { CLUTTER_STAGES, clutterGrime, clutterLevel } from '../src/domain/content/story';

describe('the cottage gets dirtier with every floor', () => {
  it('has four clear stages that never go back', () => {
    const stages = [1, 2, 3, 4, 5, 6, 7, 20].map(clutterLevel);
    expect(stages).toEqual([0, 1, 1, 2, 3, 3, 3, 3]);
    expect(new Set(stages).size).toBe(CLUTTER_STAGES);
    for (let i = 1; i < stages.length; i++) expect(stages[i]!).toBeGreaterThanOrEqual(stages[i - 1]!);
  });

  it('grime grows from 0 to 1', () => {
    expect(clutterGrime(1)).toBe(0);
    expect(clutterGrime(5)).toBe(1);
    expect(clutterGrime(99)).toBe(1);
    for (let i = 2; i <= 5; i++) expect(clutterGrime(i)).toBeGreaterThan(clutterGrime(i - 1));
  });

  it('every home keeps everything from the one before and adds more', () => {
    for (let i = 2; i <= 6; i++) {
      const before = clutterFor(i - 1);
      const now = clutterFor(i);
      if (i <= 5) expect(now.length).toBeGreaterThan(before.length);
      for (const it of before) expect(now).toContain(it);
    }
    expect(clutterFor(6)).toEqual(clutterFor(5)); // the epilogue home is the wrecked one
    expect(clutterFor(1).length).toBeGreaterThan(5); // tidy-ish, but not empty
  });

  it('is the same on every call (no random jitter)', () => {
    expect(clutterFor(5)).toEqual(clutterFor(5));
    expect(JSON.stringify(clutterFor(4))).toBe(JSON.stringify(clutterFor(4)));
  });

  it('keeps everything inside the room and loose things out of the furniture', () => {
    for (const it of clutterFor(5)) {
      expect(it.x).toBeGreaterThan(-17);
      expect(it.x).toBeLessThan(9.4);
      expect(it.z).toBeGreaterThan(-11);
      expect(it.z).toBeLessThan(11);
      if (it.y === 0 && LOOSE_ON_FLOOR.has(it.kind)) expect(insideFurniture(it.x, it.z)).toBe(false);
    }
  });

  it('flies, cockroaches and the failing lamp only come later', () => {
    expect([1, 2, 3, 4, 5].map(flyCount)).toEqual([0, 0, 4, 9, 15]);
    expect([1, 2, 3, 4, 5].map(roachCount)).toEqual([0, 0, 0, 3, 7]);
    for (let t = 0; t < 30; t += 0.05) expect(lampFlicker(2, t)).toBe(1);
    const dips = Array.from({ length: 600 }, (_, k) => lampFlicker(5, k * 0.05)).filter((v) => v < 1).length;
    expect(dips).toBeGreaterThan(10);
  });
});
