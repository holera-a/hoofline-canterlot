/**
 * Which licensed (recorded) track belongs to which moment of the game. Pure rules, no audio:
 * the audio adapter turns a cue into a file, and falls back to the built-in synth music when the
 * files are not installed.
 */
/** Tracks with a label in their file name: HOUSE, HOUSELate, FIGHT1..8, BOSS1, ENDING. */
export type LicensedCue =
  | 'house' | 'houseLate' | 'boss1' | 'ending'
  | 'fight1' | 'fight2' | 'fight3' | 'fight4' | 'fight5' | 'fight6' | 'fight7' | 'fight8';

export const LICENSED_CUES: readonly LicensedCue[] = [
  'house', 'houseLate', 'boss1', 'ending',
  'fight1', 'fight2', 'fight3', 'fight4', 'fight5', 'fight6', 'fight7', 'fight8',
];

/** The eight FIGHT tracks. */
export const FIGHT_CUES: readonly LicensedCue[] = ['fight1', 'fight2', 'fight3', 'fight4', 'fight5', 'fight6', 'fight7', 'fight8'];

/** The "late" home theme starts once three missions are behind the hero: the home scene before floor 4. */
export const HOME_LATE_FROM_FLOOR = 4;

/** Home scene shown before floor `levelIndex` (1-based). The epilogue after the last boss counts as late. */
export function homeCue(levelIndex: number, epilogue = false): LicensedCue {
  return epilogue || levelIndex >= HOME_LATE_FROM_FLOOR ? 'houseLate' : 'house';
}

/** The cue of every boss floor. */
export const BOSS_CUE: LicensedCue = 'boss1';

/**
 * Picks the FIGHT track of a new level at random. `roll` is a random number in [0, 1); the track that played on the
 * previous level (`previous`) is never picked again, so the music changes from level to level.
 */
export function pickFightCue(roll: number, previous: LicensedCue | null = null): LicensedCue {
  const pool = FIGHT_CUES.filter((c) => c !== previous);
  const r = Math.min(Math.max(roll, 0), 0.999999);
  return pool[Math.floor(r * pool.length)]!;
}

/** Victory screen. */
export const ENDING_CUE: LicensedCue = 'ending';
