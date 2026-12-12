/**
 * Which licensed (recorded) track belongs to which moment of the game. Pure rules, no audio:
 * the audio adapter turns a cue into a file, and falls back to the built-in synth music when the
 * files are not installed.
 */
import { RUN_LENGTH } from '../content/levels';

/** Tracks with a label in their file name: HOUSE, HOUSELate, FIGHT1..8, BOSS1, ENDING. */
export type LicensedCue =
  | 'house' | 'houseLate' | 'boss1' | 'ending'
  | 'fight1' | 'fight2' | 'fight3' | 'fight4' | 'fight5' | 'fight6' | 'fight7' | 'fight8';

export const LICENSED_CUES: readonly LicensedCue[] = [
  'house', 'houseLate', 'boss1', 'ending',
  'fight1', 'fight2', 'fight3', 'fight4', 'fight5', 'fight6', 'fight7', 'fight8',
];

/** Number of FIGHT tracks; endless mode cycles through them. */
export const FIGHT_TRACKS = 8;

/** The "late" home theme starts once three missions are behind the hero: the home scene before floor 4. */
export const HOME_LATE_FROM_FLOOR = 4;

/** Home scene shown before floor `levelIndex` (1-based). The epilogue after the last boss counts as late. */
export function homeCue(levelIndex: number, epilogue = false): LicensedCue {
  return epilogue || levelIndex >= HOME_LATE_FROM_FLOOR ? 'houseLate' : 'house';
}

/**
 * Fight track of a level. The boss floor (last of every lap of `RUN_LENGTH`) always plays BOSS1.
 * The other floors take FIGHT1, FIGHT2, ... in order (floor 1 -> FIGHT1, floor 2 -> FIGHT2, ...), and
 * endless laps carry on to FIGHT5..8 before starting again at FIGHT1.
 */
export function fightCue(levelIndex: number): LicensedCue {
  const index = Math.max(1, Math.floor(levelIndex)) - 1;
  const lap = Math.floor(index / RUN_LENGTH);
  const slot = index % RUN_LENGTH;
  if (slot === RUN_LENGTH - 1) return 'boss1';
  const n = (lap * (RUN_LENGTH - 1) + slot) % FIGHT_TRACKS;
  return `fight${n + 1}` as LicensedCue;
}

/** Victory screen. */
export const ENDING_CUE: LicensedCue = 'ending';
