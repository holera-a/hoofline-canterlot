import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/application/ports';
import { LICENSED_CUES, fightCue, homeCue } from '../src/domain/rules/soundtrack';

describe('licensed soundtrack rules', () => {
  it('home plays HOUSE until three missions are done, then HOUSELate', () => {
    expect([1, 2, 3].map((f) => homeCue(f))).toEqual(['house', 'house', 'house']);
    expect([4, 5, 6, 9].map((f) => homeCue(f))).toEqual(['houseLate', 'houseLate', 'houseLate', 'houseLate']);
    expect(homeCue(1, true)).toBe('houseLate'); // the epilogue comes after the last boss
  });

  it('fights go through FIGHT1..4, the boss floor plays BOSS1, endless laps continue with FIGHT5..8', () => {
    expect([1, 2, 3, 4, 5].map(fightCue)).toEqual(['fight1', 'fight2', 'fight3', 'fight4', 'boss1']);
    expect([6, 7, 8, 9, 10].map(fightCue)).toEqual(['fight5', 'fight6', 'fight7', 'fight8', 'boss1']);
    expect([11, 12].map(fightCue)).toEqual(['fight1', 'fight2']);
  });

  it('every cue the rules can return is a known track', () => {
    for (let floor = 1; floor <= 40; floor++) {
      expect(LICENSED_CUES).toContain(fightCue(floor));
      expect(LICENSED_CUES).toContain(homeCue(floor));
    }
  });

  it('the option is on by default', () => {
    expect(DEFAULT_SETTINGS.licensed).toBe(true);
  });
});
