/**
 * The soundtrack as DATA. Every track is a small "chart" that the MusicEngine plays with
 * synthesized instruments (no audio files):
 *
 *  - drum patterns are 16 characters per bar: `x` hit, `X` accented hit, `.` rest
 *  - the bass line is 16 characters: `x` chord root, `o` root an octave up, `5` the fifth,
 *    `3` the third, `-` keeps the previous note ringing, `.` rest
 *  - the lead melody is 32 characters (two bars): `0`-`3` the n-th chord tone, `4`-`7` the same an
 *    octave higher, `-` hold, `.` rest. Using chord tones keeps every melody in harmony with the chords.
 *  - `form` is a list of 4-bar sections; the song loops through it forever.
 */
import type { MusicTrack } from '../../application/ports';

export type Section = 'intro' | 'A' | 'B' | 'break' | 'build' | 'drop';

export interface TrackDef {
  readonly bpm: number;
  /** 0..0.5: how late every second 16th note is played (swing / shuffle feel). */
  readonly swing: number;
  /** MIDI note of the key root in the bass register. */
  readonly root: number;
  /** One chord per bar: [bass offset, ...chord tone offsets] in semitones above `root`. */
  readonly chords: readonly (readonly number[])[];
  /** Chords for the B sections (defaults to `chords`). */
  readonly altChords?: readonly (readonly number[])[];
  readonly form: readonly Section[];
  readonly kick: string;
  readonly snare: string;
  readonly hat: string;
  readonly open?: string;
  readonly clap?: string;
  readonly bass: string;
  readonly bassWave: OscillatorType;
  /** Low-pass cutoff of the bass (Hz). */
  readonly bassCut: number;
  /** Chord-tone index per arpeggio step (-1 = rest). */
  readonly arp: readonly number[];
  /** 1 = every 16th note, 2 = every 8th note. */
  readonly arpRate: 1 | 2;
  readonly arpWave: OscillatorType;
  readonly lead: string;
  readonly leadWave: OscillatorType;
  /** Offbeat chord stabs (electro swing piano / brass hits). */
  readonly stab?: string;
  /** Echo time in 16th notes (3 = dotted eighth). */
  readonly delay: number;
  /** Quiet track: no drums below the `drop` sections. */
  readonly calm?: boolean;
  /** Overall volume trim. */
  readonly gain?: number;
  /** Distortion of bass and lead (1 = clean-ish, 4 = darksynth growl). */
  readonly drive?: number;
}

// Chord shapes (semitones): bass note first, then the tones the pads / arps / lead use.
const min = (b: number): number[] => [b, b + 12, b + 15, b + 19, b + 22]; // minor 7
const maj = (b: number): number[] => [b, b + 12, b + 16, b + 19, b + 23]; // major 7
const dom = (b: number): number[] => [b, b + 12, b + 16, b + 19, b + 22]; // dominant 7
const tri = (b: number, third: number): number[] => [b, b + 12, b + 12 + third, b + 19, b + 24]; // triad + octave

const FOUR = 'x...x...x...x...';

export const TRACKS: Readonly<Record<Exclude<MusicTrack, 'off'>, TrackDef>> = {
  /** Title screen: mid-tempo synthwave, gated snare, big pads. */
  menu: {
    bpm: 116, swing: 0, root: 38, drive: 2.6, // D
    chords: [min(0), tri(-2, 4), tri(-5, 4), tri(-7, 4)], // Dm Bb G? (C) A-ish walk down
    altChords: [tri(3, 4), tri(-2, 4), min(0), tri(-5, 4)],
    form: ['intro', 'A', 'B', 'build', 'drop', 'break', 'B', 'drop'],
    kick: FOUR, snare: '....X.......X...', hat: '..x...x...x...x.', open: '..............x.',
    bass: 'xxoxxxoxxxoxxxox', bassWave: 'sawtooth', bassCut: 800,
    arp: [0, 1, 2, 3, 2, 1, 3, 2], arpRate: 1, arpWave: 'square',
    lead: '4---3---2-1-0---5---4---3-2-1---', leadWave: 'sawtooth',
    delay: 3, gain: 0.9,
  },
  /** Between floors at home: lazy electro-swing lounge. */
  story: {
    bpm: 92, swing: 0.3, root: 41, // F
    chords: [maj(0), min(-3), min(2), dom(-5)],
    form: ['intro', 'A', 'A', 'B'],
    kick: 'x.....x...x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.',
    bass: 'x...5...o...5...', bassWave: 'triangle', bassCut: 900,
    arp: [1, 2, 3, 2], arpRate: 2, arpWave: 'triangle',
    lead: '2-3-4---3-------1-2-3---2-------', leadWave: 'triangle',
    stab: '..x...x...x...x.', delay: 3, calm: false, gain: 0.7,
  },
  /** The Cashier's Cage: hot electro swing with clap, walking bass and brass stabs. */
  casino: {
    bpm: 126, swing: 0.26, root: 43, drive: 2, // G
    chords: [min(0), min(5), dom(-5 + 12), min(0)],
    altChords: [maj(-4), maj(-2), dom(-5 + 12), min(0)],
    form: ['A', 'B', 'build', 'drop', 'A', 'drop'],
    kick: FOUR, snare: '................', clap: '....x.......x...', hat: 'x.xxx.xxx.xxx.xx', open: '..x...x...x...x.',
    bass: 'x.3.5.o.x.3.5.3.', bassWave: 'square', bassCut: 1100,
    arp: [3, 2, 1, 2], arpRate: 1, arpWave: 'square',
    lead: '4.4.5-4-3---2-..4.4.5-6-7---6-5-', leadWave: 'sawtooth',
    stab: '..x...x...x...x.', delay: 2, gain: 0.85,
  },
  /** Run won. Major-key fanfare. */
  victory: {
    bpm: 128, swing: 0, root: 36, // C
    chords: [tri(0, 4), tri(7, 4), tri(9, 3), tri(5, 4)], // C G Am F
    form: ['drop', 'drop', 'B', 'drop'],
    kick: FOUR, snare: '....X.......X...', hat: '..x...x...x...x.', open: '..x...x...x...x.',
    bass: 'x.o.x.o.x.o.x.o.', bassWave: 'sawtooth', bassCut: 1200,
    arp: [0, 1, 2, 3, 4, 3, 2, 1], arpRate: 1, arpWave: 'square',
    lead: '4-5-6---7---6-5-4---3---2---1---', leadWave: 'square',
    delay: 3, gain: 0.85,
  },
  /** Game over: slow, sad pads, nothing else. */
  gameOver: {
    bpm: 68, swing: 0, root: 45, // A
    chords: [min(0), tri(-4, 4), tri(-9, 4), tri(-5, 4)],
    form: ['break', 'break'],
    kick: '................', snare: '................', hat: '................',
    bass: 'x---------------', bassWave: 'triangle', bassCut: 400,
    arp: [2, -1, 1, -1, 3, -1, 1, -1], arpRate: 2, arpWave: 'triangle',
    lead: '................................', leadWave: 'triangle',
    delay: 4, calm: true, gain: 0.7,
  },
  // ------------------------------------------------------------- locations
  /** Canterlot Lobby: noir synthwave, dark and elegant. */
  lobby: {
    bpm: 128, swing: 0, root: 38, drive: 3.2, // D minor
    chords: [min(0), tri(-2, 4), tri(-9, 4), tri(-5, 4)], // Dm Bb F C
    altChords: [tri(-2, 4), tri(-5, 4), min(0), tri(-5, 4)],
    form: ['A', 'B', 'A', 'build', 'drop', 'drop', 'break', 'build', 'drop'],
    kick: FOUR, snare: '....X.......X...', hat: '..x...x...x...x.', open: '......x.......x.',
    bass: 'xxoxxxoxxxoxxo5o', bassWave: 'sawtooth', bassCut: 900,
    arp: [0, 2, 1, 3, 2, 1, 0, 3], arpRate: 1, arpWave: 'square',
    lead: '4---6---5-4-3---2---3---4---5---', leadWave: 'sawtooth',
    delay: 3,
  },
  /** Slot Hall: dark electro swing (G minor) with brass stabs. */
  slotHall: {
    bpm: 130, swing: 0.16, root: 43, drive: 2.8, // G minor
    chords: [min(0), min(5), tri(3, 4), dom(2)],
    altChords: [tri(-4, 4), tri(-2, 4), min(0), dom(2)],
    form: ['A', 'B', 'build', 'drop', 'A', 'B', 'break', 'build', 'drop'],
    kick: FOUR, snare: '....x.......x...', clap: '....x.......x..x', hat: 'xxx.xxx.xxx.xxx.', open: '..x...x...x...x.',
    bass: 'xx5xoxx5xx5xoxx3', bassWave: 'sawtooth', bassCut: 1000,
    arp: [3, 1, 2, 0], arpRate: 1, arpWave: 'square',
    lead: '4.4.4-3-2-3-4---6-5-4-3-2-1-0---', leadWave: 'sawtooth',
    stab: '..x...x...x...x.', delay: 2,
  },
  /** Pinkie's Party Room: bouncy major-key electro pop. */
  party: {
    bpm: 136, swing: 0, root: 41, drive: 2.2, // F major
    chords: [tri(0, 4), tri(-3, 3), tri(5, 4), tri(7, 4)], // F Dm Bb C
    form: ['A', 'B', 'build', 'drop', 'B', 'drop'],
    kick: FOUR, snare: '....x.......x...', clap: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', open: '..x...x...x...x.',
    bass: 'x.o.x.o.x.oxx.o5', bassWave: 'sawtooth', bassCut: 1400,
    arp: [0, 2, 1, 3, 4, 3, 2, 1], arpRate: 1, arpWave: 'square',
    lead: '4-4-6-4-7---6---4-4-6-4-5---4---', leadWave: 'square',
    stab: '..x...x...x...x.', delay: 3,
  },
  /** Roulette Pit: tango / habanera rhythm in E minor. */
  roulette: {
    bpm: 126, swing: 0, root: 40, drive: 2.8, // E minor
    chords: [min(0), min(5), dom(-1 + 12), min(0)],
    altChords: [tri(-4, 4), min(5), dom(-1 + 12), min(0)],
    form: ['A', 'B', 'A', 'build', 'drop', 'break', 'drop'],
    kick: 'x..x..x.x..x..x.', snare: '....x.......x.x.', hat: 'x.x.x.x.x.x.x.x.', clap: '............x...',
    bass: 'xx.5xxo.xx.5xxox', bassWave: 'sawtooth', bassCut: 950,
    arp: [2, 1, 0, 1, 3, 2, 1, 2], arpRate: 2, arpWave: 'triangle',
    lead: '4---3-2-3---1---5---4-3-4---2---', leadWave: 'sawtooth',
    stab: 'x..x..x.........', delay: 3,
  },
  /** Discord's Menagerie: jungle drums and a growling bass in C minor. */
  menagerie: {
    bpm: 134, swing: 0.08, root: 36, drive: 3.6, // C minor
    chords: [min(0), min(0), tri(8, 4), tri(7, 4)],
    altChords: [min(5), tri(3, 4), tri(8, 4), tri(7, 4)],
    form: ['A', 'B', 'build', 'drop', 'break', 'build', 'drop', 'drop'],
    kick: 'x..x..x...x..x..', snare: '....x.......x...', hat: 'x.xxx.xxx.xxx.xx', open: '......x.......x.',
    bass: 'xxxoxxxoxxxoxx5o', bassWave: 'sawtooth', bassCut: 700,
    arp: [0, 3, 1, 3, 2, 3, 1, 3], arpRate: 1, arpWave: 'sawtooth',
    lead: '4-----3-2-----1-0---1---2---3---', leadWave: 'sawtooth',
    delay: 3,
  },
  /** Discord's Vault: fast and furious, phrygian E (E-F clash). */
  boss: {
    bpm: 150, swing: 0, root: 40, drive: 4, // E phrygian
    chords: [min(0), tri(1, 4), min(0), tri(-2, 4)],
    altChords: [tri(1, 4), tri(3, 4), min(5), tri(1, 4)],
    form: ['build', 'drop', 'drop', 'B', 'build', 'drop', 'break', 'drop'],
    kick: 'x...x...x...x.x.', snare: '....X.......X...', hat: 'xxxxxxxxxxxxxxxx', open: '..x...x...x...x.', clap: '....x.......x...',
    bass: 'xxxoxxxoxxxoxx5o', bassWave: 'sawtooth', bassCut: 900,
    arp: [0, 1, 2, 3, 4, 3, 2, 1], arpRate: 1, arpWave: 'sawtooth',
    lead: '4-5-4---3-4-3---7---6-5-4-5-6---', leadWave: 'sawtooth',
    delay: 3,
  },
};
