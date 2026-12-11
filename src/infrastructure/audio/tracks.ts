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
  /** Plays the squelchy 16th-note acid riff in fights (off by default: it clutters the mix). */
  readonly acid?: boolean;
  /** Side-chain depth 0..1: how hard the kick pushes the synths down (0.88 is the default pump). */
  readonly pump?: number;
  /** Number of detuned saw voices per pad note (supersaw width), default 2. */
  readonly padVoices?: number;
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
    bpm: 104, swing: 0, root: 38, drive: 2.8, pump: 0.9, padVoices: 5, // D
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
  // Combat themes are dark, hypnotic synthwave: short minor loops that repeat until they get under
  // the skin, a deep side-chain pump, wide supersaw pads, a gritty rolling bass and a worn-tape tone.
  // Fewer notes, more pressure: the melodies are sparse and only arrive in the drops.

  /** Canterlot Lobby: "night shift" - a slow-burning D minor pulse, off-beat bass under a steady kick. */
  lobby: {
    bpm: 112, swing: 0, root: 38, drive: 3.4, pump: 0.92, padVoices: 4, // D minor
    chords: [tri(0, 3), tri(-4, 4), tri(5, 3), tri(7, 4)], // Dm Bb Gm A
    altChords: [tri(-4, 4), tri(-2, 4), tri(0, 3), tri(7, 4)], // Bb C Dm A
    form: ['intro', 'A', 'A', 'B', 'build', 'drop', 'drop', 'break', 'B', 'build', 'drop'],
    kick: FOUR, snare: '....X.......X...', hat: '..x...x...x...x.', open: '..............x.',
    bass: '.xox.xox.xox.xo5', bassWave: 'sawtooth', bassCut: 700,
    arp: [0, 2, 1, 2, 3, 2, 1, 2], arpRate: 1, arpWave: 'square',
    lead: '4-------5---3---2-------1---0---', leadWave: 'sawtooth',
    delay: 3, gain: 0.95,
  },
  /** Slot Hall: "red neon" - a G minor grind, eighth-note octave bass and a stuttering hook. */
  slotHall: {
    bpm: 118, swing: 0, root: 43, drive: 3.6, pump: 0.9, padVoices: 4, // G minor
    chords: [tri(0, 3), tri(-4, 4), tri(-7, 3), tri(-5, 4)], // Gm Eb Cm D
    altChords: [tri(-4, 4), tri(-2, 4), tri(0, 3), tri(0, 3)], // Eb F Gm Gm
    form: ['intro', 'A', 'B', 'build', 'drop', 'A', 'B', 'build', 'drop', 'drop'],
    kick: FOUR, snare: '....X.......X...', clap: '............x...', hat: 'x.x.x.x.x.x.x.x.', open: '..x...x...x...x.',
    bass: 'xoxoxoxoxoxoxoxo', bassWave: 'sawtooth', bassCut: 650,
    arp: [0, 1, 2, 3, 2, 1, -1, 1], arpRate: 1, arpWave: 'sawtooth',
    lead: '4.4.4---3---2---4.4.4---5---3---', leadWave: 'sawtooth',
    delay: 3,
  },
  /** Pinkie's Party Room: "sugar rush" - bright but restless F major disco pump. */
  party: {
    bpm: 124, swing: 0, root: 41, drive: 2.6, pump: 0.85, padVoices: 3, // F major
    chords: [tri(0, 4), tri(-3, 3), tri(5, 4), tri(7, 4)], // F Dm Bb C
    altChords: [tri(-3, 3), tri(5, 4), tri(0, 4), tri(7, 4)],
    form: ['A', 'B', 'build', 'drop', 'B', 'build', 'drop', 'drop'],
    kick: FOUR, snare: '....x.......x...', clap: '....x.......x...', hat: '..x...x...x...x.', open: '..x...x...x...x.',
    bass: '.xo..xo..xo..xo5', bassWave: 'sawtooth', bassCut: 1100,
    arp: [0, 2, 4, 2, 1, 3, 4, 3], arpRate: 1, arpWave: 'square',
    lead: '4---4-5-6-------5---4---3-------', leadWave: 'square',
    stab: '..x...x...x...x.', delay: 3,
  },
  /** Roulette Pit: "black on red" - a slow habanera stomp in E minor, menacing and patient. */
  roulette: {
    bpm: 108, swing: 0, root: 40, drive: 3.4, pump: 0.86, padVoices: 4, // E minor
    chords: [tri(0, 3), tri(-2, 4), tri(-4, 4), tri(-5, 4)], // Em D C B
    altChords: [tri(5, 3), tri(-4, 4), tri(0, 3), tri(-5, 4)], // Am C Em B
    form: ['intro', 'A', 'B', 'build', 'drop', 'break', 'B', 'build', 'drop'],
    kick: 'x..x..x.x..x..x.', snare: '....X.......X...', hat: '..x...x...x...x.', clap: '..............x.',
    bass: 'x--x--x-x--x--o-', bassWave: 'sawtooth', bassCut: 600,
    arp: [2, 1, 0, 1, 3, 1, 0, 1], arpRate: 2, arpWave: 'triangle',
    lead: '4-------3-2-----1-------2---0---', leadWave: 'sawtooth',
    stab: 'x..x..x.........', delay: 3,
  },
  /** Discord's Menagerie: "the zoo at 3 a.m." - half-time C minor crawl, the snare only on beat three. */
  menagerie: {
    bpm: 100, swing: 0, root: 36, drive: 4, pump: 0.94, padVoices: 5, // C minor
    chords: [tri(0, 3), tri(0, 3), tri(-4, 4), tri(-5, 4)], // Cm Cm Ab G
    altChords: [tri(5, 3), tri(3, 4), tri(-4, 4), tri(-5, 4)], // Fm Eb Ab G
    form: ['intro', 'A', 'B', 'build', 'drop', 'drop', 'break', 'build', 'drop'],
    kick: 'x.....x...x.....', snare: '........X.......', hat: 'x.x.x.x.x.x.x.x.', open: '......x.......x.',
    bass: 'xxx.xxo.xxx.xx5.', bassWave: 'sawtooth', bassCut: 520,
    arp: [0, 3, 1, 3, 2, 3, 1, 3], arpRate: 2, arpWave: 'sawtooth',
    lead: '4---------------3-------2---1---', leadWave: 'sawtooth',
    delay: 4, gain: 1.05,
  },
  /** Discord's Vault: "no exit" - E phrygian, the only theme that keeps the screaming acid line. */
  boss: {
    bpm: 132, swing: 0, root: 40, drive: 4.2, pump: 0.95, padVoices: 4, acid: true, // E phrygian
    chords: [tri(0, 3), tri(1, 4), tri(0, 3), tri(-2, 4)], // Em F Em D
    altChords: [tri(1, 4), tri(3, 4), tri(5, 3), tri(1, 4)], // F G Am F
    form: ['build', 'drop', 'drop', 'B', 'build', 'drop', 'drop'],
    kick: FOUR, snare: '....X.......X...', hat: 'x.xxx.xxx.xxx.xx', open: '..x...x...x...x.', clap: '....x.......x...',
    bass: 'xoxoxoxoxoxoxoxo', bassWave: 'sawtooth', bassCut: 800,
    arp: [0, 1, 2, 1, 3, 1, 2, 1], arpRate: 1, arpWave: 'sawtooth',
    lead: '4---5---4-------7-------6---5---', leadWave: 'sawtooth',
    delay: 3,
  },
};
