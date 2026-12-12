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
  /** Rhythmic gate for the pad chords: 16 steps, `x` open, `.` closed ("chopped" synths). */
  readonly gate?: string;
  /** Lead volume trim (default 1): themes with a loud lead drop need it lower so the low end stays in charge. */
  readonly leadGain?: number;
}

// Chord shapes (semitones): bass note first, then the tones the pads / arps / lead use.
const tri = (b: number, third: number): number[] => [b, b + 12, b + 12 + third, b + 19, b + 24]; // triad + octave

const FOUR = 'x...x...x...x...';

export const TRACKS: Readonly<Record<Exclude<MusicTrack, 'off'>, TrackDef>> = {
  // Reference mood for the whole soundtrack: Hotline Miami style synth music. Heavy, round low end
  // (60-250 Hz carries about half of the energy), almost nothing above 4 kHz, sustained saw leads,
  // a steady pump from the kick, backbeat on 2 and 4 with syncopated kicks around the third beat,
  // sparse hats, rhythmically chopped synth chords. Every track keeps its own key and tempo.

  /** Title screen: "silver lights" - a slow C# minor hypnosis, long pads, a kick that skips a beat. */
  menu: {
    bpm: 96, swing: 0, root: 37, drive: 2.4, pump: 0.72, padVoices: 5, // C# minor
    chords: [tri(0, 3), tri(-4, 4), tri(3, 4), tri(-2, 4)], // C#m A E B
    altChords: [tri(-4, 4), tri(-2, 4), tri(0, 3), tri(3, 4)],
    form: ['intro', 'A', 'B', 'build', 'drop', 'break', 'B', 'drop'],
    kick: 'x...x.x.....x...', snare: '....X.......X...', hat: 'x...x..x...xx...', open: '..............x.',
    bass: 'x-----x---x-x---', bassWave: 'sawtooth', bassCut: 560,
    arp: [0, 2, 1, 3, 2, 1, 3, 2], arpRate: 2, arpWave: 'sawtooth',
    lead: '4-------3---2---1-------2---3---', leadWave: 'sawtooth',
    delay: 3, gain: 1,
  },
  /** Between floors at home: a warm, slow A minor loop - the same sound, just closer to the fire. */
  story: {
    bpm: 88, swing: 0, root: 45, drive: 1.8, pump: 0.55, padVoices: 4, // A minor
    chords: [tri(0, 3), tri(-4, 4), tri(3, 4), tri(-2, 4)], // Am F C G
    form: ['intro', 'A', 'A', 'B'],
    kick: 'x.......x.x.....', snare: '....x.......x...', hat: 'x...x...x...x...',
    bass: 'x-------x-o-x---', bassWave: 'sawtooth', bassCut: 480,
    arp: [0, 1, 2, 3, 2, 1, -1, 1], arpRate: 2, arpWave: 'triangle',
    lead: '2-------3---4---3-------2-------', leadWave: 'sawtooth',
    delay: 3, calm: false, gain: 0.85,
  },
  /** The Cashier's Cage: "miami disco" - an F major dance floor, pumping octave bass, a clap on 2 and 4. */
  casino: {
    bpm: 117, swing: 0.05, root: 41, drive: 2.6, pump: 0.74, padVoices: 4, // F
    chords: [tri(0, 4), tri(-3, 3), tri(5, 4), tri(-5, 4)], // F Dm Bb C
    altChords: [tri(-3, 3), tri(5, 4), tri(0, 4), tri(-5, 4)],
    form: ['A', 'B', 'build', 'drop', 'A', 'drop'],
    kick: FOUR, snare: '................', clap: '....x.......x...', hat: 'x.xxx..xx.xxx.xx', open: '..x...x...x...x.',
    bass: 'x.o.xxo.x.o.xxo.', bassWave: 'sawtooth', bassCut: 760,
    arp: [0, 2, 1, 3, 2, 3, 1, 2], arpRate: 1, arpWave: 'square',
    lead: '4---5---6-------5---4-3-4---3---', leadWave: 'sawtooth',
    stab: '..x...x...x...x.', delay: 2, gain: 0.95,
  },
  /** Run won. Triumphant F major: the disco groove with the lead lifted an octave. */
  victory: {
    bpm: 117, swing: 0, root: 41, drive: 2.2, pump: 0.7, padVoices: 5, // F
    chords: [tri(0, 4), tri(-5, 4), tri(-3, 3), tri(5, 4)], // F C Dm Bb
    form: ['drop', 'drop', 'B', 'drop'],
    kick: FOUR, snare: '....X.......X...', hat: 'x.xxx..xx.xxx.xx', open: '..x...x...x...x.',
    bass: 'x.o.xxo.x.o.xxo.', bassWave: 'sawtooth', bassCut: 900, leadGain: 0.5,
    arp: [0, 1, 2, 3, 4, 3, 2, 1], arpRate: 1, arpWave: 'square',
    lead: '4---6---7-------6---5---4-------', leadWave: 'sawtooth',
    delay: 3, gain: 0.95,
  },
  /** Game over: slow, heavy C# minor pads, a lone arpeggio. */
  gameOver: {
    bpm: 72, swing: 0, root: 37, drive: 1.6, padVoices: 5, // C# minor
    chords: [tri(0, 3), tri(-4, 4), tri(-9, 4), tri(-2, 4)],
    form: ['break', 'break'],
    kick: '................', snare: '................', hat: '................',
    bass: 'x---------------', bassWave: 'sawtooth', bassCut: 300,
    arp: [2, -1, 1, -1, 3, -1, 1, -1], arpRate: 2, arpWave: 'triangle',
    lead: '................................', leadWave: 'triangle',
    delay: 4, calm: true, gain: 0.85,
  },
  // ------------------------------------------------------------- locations
  // Combat themes: the groove of the references - a kick that skips around beat three, the backbeat on
  // 2 and 4, a thick rolling bass, chopped pads, a sustained lead that only arrives in the drops.

  /** Canterlot Lobby: "deep cover" - F# minor at 123 BPM, chopped chords over a syncopated kick. */
  lobby: {
    bpm: 123, swing: 0, root: 42, drive: 3.4, pump: 0.74, padVoices: 5, gate: 'x.xx.xx.xx.xx.x.', // F# minor
    chords: [tri(0, 3), tri(-4, 4), tri(3, 4), tri(-2, 4)], // F#m D A E
    altChords: [tri(-4, 4), tri(-2, 4), tri(0, 3), tri(-5, 3)], // D E F#m C#m
    form: ['intro', 'A', 'A', 'B', 'build', 'drop', 'drop', 'break', 'B', 'build', 'drop'],
    kick: 'x...x...x.x.xx..', snare: '....X.......X...', hat: '....x.......x...', open: '..............x.',
    bass: '.xox.xox.xox.xo5', bassWave: 'sawtooth', bassCut: 950,
    arp: [0, 2, 1, 2, 3, 2, 1, 2], arpRate: 1, arpWave: 'square',
    lead: '4-------5---3---2-------1---0---', leadWave: 'sawtooth',
    delay: 3, gain: 1,
  },
  /** Slot Hall: "red neon" - a D minor disco grind: 16th hats, octave bass, a clap on every backbeat. */
  slotHall: {
    bpm: 117, swing: 0, root: 38, drive: 3.4, pump: 0.72, padVoices: 4, gate: 'xx.xx.xx.xx.xx.x', // D minor
    chords: [tri(0, 3), tri(-4, 4), tri(3, 4), tri(-2, 4)], // Dm Bb F C
    altChords: [tri(-4, 4), tri(-2, 4), tri(0, 3), tri(0, 3)], // Bb C Dm Dm
    form: ['intro', 'A', 'B', 'build', 'drop', 'A', 'B', 'build', 'drop', 'drop'],
    kick: FOUR, snare: '....X.......X...', clap: '............x...', hat: 'x.xxx..xx.xxx.xx', open: '..x...x...x...x.',
    bass: 'xoxoxoxoxoxoxoxo', bassWave: 'sawtooth', bassCut: 620,
    arp: [0, 1, 2, 3, 2, 1, -1, 1], arpRate: 1, arpWave: 'sawtooth',
    lead: '4.4.4---3---2---4.4.4---5---3---', leadWave: 'sawtooth',
    delay: 3, gain: 1,
  },
  /** Pinkie's Party Room: "sugar rush" - bright F major disco, the sunniest of the themes. */
  party: {
    bpm: 121, swing: 0, root: 41, drive: 2.6, pump: 0.7, padVoices: 4, // F major
    chords: [tri(0, 4), tri(-3, 3), tri(5, 4), tri(-5, 4)], // F Dm Bb C
    altChords: [tri(-3, 3), tri(5, 4), tri(0, 4), tri(-5, 4)],
    form: ['A', 'B', 'build', 'drop', 'B', 'build', 'drop', 'drop'],
    kick: FOUR, snare: '....x.......x...', clap: '....x.......x...', hat: 'x.xxx.xxx.xxx.xx', open: '..x...x...x...x.',
    bass: 'x.o.xxo.x.o.xxo.', bassWave: 'sawtooth', bassCut: 900,
    arp: [0, 2, 4, 2, 1, 3, 4, 3], arpRate: 1, arpWave: 'square',
    lead: '4---4-5-6-------5---4---3-------', leadWave: 'sawtooth',
    stab: '..x...x...x...x.', delay: 3, gain: 0.95,
  },
  /** Roulette Pit: "black on red" - a slow G# minor stomp, a sparse kick and long held notes. */
  roulette: {
    bpm: 98, swing: 0, root: 44, drive: 3.2, pump: 0.72, padVoices: 5, // G# minor
    chords: [tri(0, 3), tri(-4, 4), tri(3, 4), tri(-2, 4)], // G#m E B F#
    altChords: [tri(-4, 4), tri(-2, 4), tri(0, 3), tri(3, 4)],
    form: ['intro', 'A', 'B', 'build', 'drop', 'break', 'B', 'build', 'drop'],
    kick: 'x...x.x.....x...', snare: '....X.......X...', hat: 'x...x..x...xx...', clap: '..............x.',
    bass: 'x-----x---x-x---', bassWave: 'sawtooth', bassCut: 560,
    arp: [2, 1, 0, 1, 3, 1, 0, 1], arpRate: 2, arpWave: 'sawtooth',
    lead: '4-------3---2---1-------2-------', leadWave: 'sawtooth',
    stab: 'x..x..x.........', delay: 3, gain: 1,
  },
  /** Discord's Menagerie: "the zoo at 3 a.m." - B minor at 108 BPM, half-time snare, hard chopped chords. */
  menagerie: {
    bpm: 108, swing: 0, root: 35, drive: 4, pump: 0.8, padVoices: 5, gate: 'x..x..x.xx..x.x.', // B minor
    chords: [tri(0, 3), tri(-4, 4), tri(3, 4), tri(-2, 4)], // Bm G D A
    altChords: [tri(5, 3), tri(3, 4), tri(-4, 4), tri(-2, 4)], // Em D G A
    form: ['intro', 'A', 'B', 'build', 'drop', 'drop', 'break', 'build', 'drop'],
    kick: 'x..x..x...x.x...', snare: '........X.......', hat: 'x.x.x.x.x.x.x.x.', open: '......x.......x.',
    bass: 'xxx.xxo.xxx.xx5.', bassWave: 'sawtooth', bassCut: 880,
    arp: [0, 3, 1, 3, 2, 3, 1, 3], arpRate: 2, arpWave: 'sawtooth',
    lead: '4---------------3-------2---1---', leadWave: 'sawtooth',
    delay: 4, gain: 1.05,
  },
  /** Discord's Vault: "no exit" - E phrygian at 128 BPM, the only theme that keeps the screaming acid line. */
  boss: {
    bpm: 128, swing: 0, root: 40, drive: 4.2, pump: 0.78, padVoices: 4, acid: true, gate: 'x.x.xx.xx.x.xx.x', // E phrygian
    chords: [tri(0, 3), tri(1, 4), tri(0, 3), tri(-2, 4)], // Em F Em D
    altChords: [tri(1, 4), tri(3, 4), tri(5, 3), tri(1, 4)], // F G Am F
    form: ['build', 'drop', 'drop', 'B', 'build', 'drop', 'drop'],
    kick: 'x...x...x...x.x.', snare: '....X.......X...', hat: 'x.xxx.xxx.xxx.xx', open: '..x...x...x...x.', clap: '....x.......x...',
    bass: 'xoxoxoxoxoxoxoxo', bassWave: 'sawtooth', bassCut: 700, leadGain: 0.6,
    arp: [0, 1, 2, 1, 3, 1, 2, 1], arpRate: 1, arpWave: 'sawtooth',
    lead: '4---5---4-------7-------6---5---', leadWave: 'sawtooth',
    delay: 3, gain: 1,
  },
};
