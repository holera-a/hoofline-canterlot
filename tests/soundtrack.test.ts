import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/application/ports';
import { FIGHT_CUES, LICENSED_CUES, homeCue, pickFightCue } from '../src/domain/rules/soundtrack';

describe('licensed soundtrack rules', () => {
  it('home plays HOUSE until three missions are done, then HOUSELate', () => {
    expect([1, 2, 3].map((f) => homeCue(f))).toEqual(['house', 'house', 'house']);
    expect([4, 5, 6, 9].map((f) => homeCue(f))).toEqual(['houseLate', 'houseLate', 'houseLate', 'houseLate']);
    expect(homeCue(1, true)).toBe('houseLate'); // the epilogue comes after the last boss
  });

  it('every level gets a random FIGHT track that differs from the previous one', () => {
    expect(pickFightCue(0)).toBe('fight1');
    expect(pickFightCue(0.999)).toBe('fight8');
    expect(pickFightCue(0, 'fight1')).toBe('fight2'); // fight1 is excluded
    for (let i = 0; i < 200; i++) {
      const prev = FIGHT_CUES[i % 8]!;
      const next = pickFightCue((i * 0.37) % 1, prev);
      expect(next).not.toBe(prev);
      expect(FIGHT_CUES).toContain(next);
    }
    const seen = new Set(Array.from({ length: 80 }, (_, i) => pickFightCue(i / 80)));
    expect(seen.size).toBe(8); // all eight tracks can come up
  });

  it('every cue the rules can return is a known track', () => {
    for (let floor = 1; floor <= 40; floor++) {
      expect(LICENSED_CUES).toContain(homeCue(floor));
      expect(LICENSED_CUES).toContain(pickFightCue(floor / 41));
    }
  });

  it('the option is on by default', () => {
    expect(DEFAULT_SETTINGS.licensed).toBe(true);
  });
});
