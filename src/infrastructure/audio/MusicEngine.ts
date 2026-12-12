import type { MusicState, MusicTrack } from '../../application/ports';
import { TRACKS, type Section, type TrackDef } from './tracks';

/** tanh soft clipping curve (distortion for bass, lead and kick). */
function driveCurve(drive: number): Float32Array<ArrayBuffer> {
  const n = 1024;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  const norm = Math.tanh(drive);
  for (let i = 0; i < n; i++) curve[i] = Math.tanh(((i / (n - 1)) * 2 - 1) * drive) / norm;
  return curve;
}

const midi = (n: number): number => 440 * 2 ** ((n - 69) / 12);

/** Acid riff over one bar (chord-tone index, 4+ = an octave up, -1 = rest). */
const ACID = [0, 0, 4, 0, 1, -1, 0, 6, 0, 2, 0, 4, 3, 0, 5, 1];

/** Which layers a section uses before the intensity adds its own. */
const SECTION_LAYERS: Readonly<Record<Section, { kick: boolean; snare: boolean; bass: boolean; arp: boolean; lead: boolean; stab: boolean; open: boolean }>> = {
  intro: { kick: true, snare: false, bass: true, arp: false, lead: false, stab: false, open: false },
  A: { kick: true, snare: true, bass: true, arp: false, lead: false, stab: true, open: false },
  B: { kick: true, snare: true, bass: true, arp: true, lead: false, stab: true, open: false },
  break: { kick: false, snare: false, bass: false, arp: true, lead: false, stab: false, open: false },
  build: { kick: true, snare: true, bass: true, arp: true, lead: false, stab: false, open: false },
  drop: { kick: true, snare: true, bass: true, arp: true, lead: true, stab: true, open: true },
};

/**
 * A small synthesizer band driven by a look-ahead step sequencer.
 *
 *   drums ──────────────┐
 *   bass / pads / arps ─┴─> duck (side-chain) ─> tone filter ─> music out ─> master
 *          └─> echo (delay) and reverb sends ───────┘
 *
 * The kick drum pumps the `duck` gain (side-chain compression), the combo opens the tone
 * filter and fades in layers, and alicorn mode adds a rainbow sparkle layer and more tempo.
 * Songs are made of 4-bar sections (intro, A, B, break, build, drop): a build ends with a
 * snare roll, a noise riser and a beat of silence, and the drop lands with a crash.
 */
export class MusicEngine {
  private readonly out: GainNode;
  private readonly duck: GainNode;
  private readonly tone: BiquadFilterNode;
  private readonly delay: DelayNode;
  private readonly delaySend: GainNode;
  private readonly reverbSend: GainNode;
  private readonly drums: GainNode;
  /** Distorted buses: the darksynth growl of the bass, the scream of the lead, the punch of the kick. */
  private readonly bassBus: GainNode;
  private readonly leadBus: GainNode;
  private readonly kickBus: GainNode;
  private readonly bassShaper: WaveShaperNode;
  private readonly leadShaper: WaveShaperNode;
  private dipUntil = 0;
  private arpSide = 0.55;
  /** Music volume from the settings (0..1). */
  private volume = 0.7;
  private readonly fader: GainNode;
  private readonly hiss: GainNode;

  private wanted: MusicState = { track: 'off', intensity: 0, alicorn: false };
  private playing: MusicTrack = 'off';
  private def: TrackDef | null = null;
  /** Smoothed intensity so layers fade instead of jumping. */
  private heat = 0;
  private step = 0;
  private bar = 0;
  private nextTime = 0;

  constructor(private readonly ctx: AudioContext, destination: AudioNode, private readonly noise: AudioBuffer) {
    this.out = ctx.createGain();
    this.out.gain.value = 0.9;
    this.fader = ctx.createGain();
    this.fader.gain.value = this.volume / 0.7;
    // "worn cassette" stage: slow pitch wobble (wow), warm saturation and a rolled-off top end
    const wow = ctx.createDelay(0.05);
    wow.delayTime.value = 0.012;
    const wowLfo = ctx.createOscillator();
    wowLfo.frequency.value = 0.45;
    const wowDepth = ctx.createGain();
    wowDepth.gain.value = 0.0011;
    wowLfo.connect(wowDepth).connect(wow.delayTime);
    const flutter = ctx.createOscillator();
    flutter.frequency.value = 6.3;
    const flutterDepth = ctx.createGain();
    flutterDepth.gain.value = 0.00006;
    flutter.connect(flutterDepth).connect(wow.delayTime);
    wowLfo.start();
    flutter.start();
    const tape = ctx.createWaveShaper();
    tape.curve = driveCurve(1.3);
    tape.oversample = '2x';
    const warmth = ctx.createBiquadFilter();
    warmth.type = 'lowshelf';
    warmth.frequency.value = 130;
    warmth.gain.value = 3;
    // the soundtrack lives below ~4 kHz: two cascaded low-passes give a steep (24 dB/oct) roll-off
    const top = ctx.createBiquadFilter();
    top.type = 'lowpass';
    top.frequency.value = 4600;
    top.Q.value = 0.6;
    const top2 = ctx.createBiquadFilter();
    top2.type = 'lowpass';
    top2.frequency.value = 5200;
    top2.Q.value = 0.5;
    // bus compressor: the whole band glues together and every section sits at nearly the same loudness
    const glue = ctx.createDynamicsCompressor();
    glue.threshold.value = -22;
    glue.knee.value = 10;
    glue.ratio.value = 5;
    glue.attack.value = 0.006;
    glue.release.value = 0.16;
    const makeup = ctx.createGain();
    makeup.gain.value = 1.9;
    this.out.connect(wow).connect(tape).connect(warmth).connect(top).connect(top2).connect(glue).connect(makeup).connect(this.fader).connect(destination);
    // tape hiss bed (only while a song plays)
    const hissSrc = ctx.createBufferSource();
    hissSrc.buffer = noise;
    hissSrc.loop = true;
    const hissHp = ctx.createBiquadFilter();
    hissHp.type = 'highpass';
    hissHp.frequency.value = 5000;
    this.hiss = ctx.createGain();
    this.hiss.gain.value = 0;
    hissSrc.connect(hissHp).connect(this.hiss).connect(this.fader);
    hissSrc.start();

    this.tone = ctx.createBiquadFilter();
    this.tone.type = 'lowpass';
    this.tone.frequency.value = 18000;
    this.tone.Q.value = 0.8;
    this.tone.connect(this.out);

    this.duck = ctx.createGain();
    this.duck.connect(this.tone);
    this.drums = ctx.createGain();
    this.drums.gain.value = 1;
    this.drums.connect(this.out);

    const shaped = (drive: number, cut: number, into: AudioNode): [GainNode, WaveShaperNode] => {
      const input = ctx.createGain();
      const shaper = ctx.createWaveShaper();
      shaper.curve = driveCurve(drive);
      shaper.oversample = '2x';
      const tame = ctx.createBiquadFilter();
      tame.type = 'lowpass';
      tame.frequency.value = cut;
      const level = ctx.createGain();
      level.gain.value = 0.7;
      input.connect(shaper).connect(tame).connect(level).connect(into);
      return [input, shaper];
    };
    [this.bassBus, this.bassShaper] = shaped(3, 5200, this.duck);
    [this.leadBus, this.leadShaper] = shaped(2, 7000, this.duck);
    [this.kickBus] = shaped(2.4, 9000, this.drums);
    this.kickBus.gain.value = 0.95;

    // ping-pong-ish echo with a darkened feedback loop
    this.delay = ctx.createDelay(2);
    const feedback = ctx.createGain();
    feedback.gain.value = 0.38;
    const darken = ctx.createBiquadFilter();
    darken.type = 'lowpass';
    darken.frequency.value = 2600;
    this.delaySend = ctx.createGain();
    this.delaySend.gain.value = 0.32;
    this.delaySend.connect(this.delay);
    this.delay.connect(darken).connect(feedback).connect(this.delay);
    darken.connect(this.tone);

    // reverb: a convolver fed with two seconds of decaying noise
    const reverb = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 2.2);
    const impulse = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = impulse.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
    }
    reverb.buffer = impulse;
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.35;
    this.reverbSend.connect(reverb).connect(this.tone);
    this.nextTime = ctx.currentTime + 0.1;
  }

  /** Settings: music volume 0..1 (0.7 is the mix the tracks were balanced at). */
  setVolume(volume: number): void {
    this.volume = volume;
    this.fader.gain.setTargetAtTime(volume / 0.7, this.ctx.currentTime, 0.05);
  }

  /** Slow motion: the music sinks under water for a moment. */
  slowMotion(seconds: number): void {
    this.dipUntil = this.ctx.currentTime + seconds;
    this.tone.frequency.cancelScheduledValues(this.ctx.currentTime);
    this.tone.frequency.setTargetAtTime(420, this.ctx.currentTime, 0.05);
  }

  set(state: MusicState): void {
    this.wanted = state;
  }

  /** Called every ~25 ms: queues the notes of the next 120 ms. */
  schedule(muted: boolean): void {
    const ctx = this.ctx;
    if (muted || (this.wanted.track === 'off' && this.playing === 'off')) {
      this.nextTime = Math.max(this.nextTime, ctx.currentTime + 0.05);
      return;
    }
    this.heat += (this.wanted.intensity - this.heat) * 0.06;
    while (this.nextTime < ctx.currentTime + 0.12) {
      // change songs on a bar line (or straight away when nothing is playing)
      if (this.wanted.track !== this.playing && (this.step % 16 === 0 || this.playing === 'off' || this.wanted.track === 'off')) this.switchTo(this.wanted.track);
      if (!this.def) {
        this.nextTime = ctx.currentTime + 0.05;
        return;
      }
      // the tempo leans forward as the combo grows: the fight pulls the player along
      const tempo = this.def.bpm * (this.wanted.alicorn ? 1.07 : 1 + Math.max(0, this.heat - 0.3) * 0.05);
      const stepLen = 60 / tempo / 4;
      this.playStep(this.def, this.nextTime, stepLen);
      this.nextTime += stepLen;
      this.step += 1;
      if (this.step % 16 === 0) this.bar += 1;
    }
    // the combo opens the filter: muffled while sneaking, full and bright in a fight
    const k = this.wanted.alicorn ? 1 : this.heat;
    const floor = this.isCombat() ? 2600 : 1800;
    let cutoff = this.def?.calm ? 5000 : floor + k * k * 3200;
    if (ctx.currentTime < this.dipUntil) cutoff = 420;
    this.tone.frequency.setTargetAtTime(cutoff, ctx.currentTime, ctx.currentTime < this.dipUntil ? 0.05 : 0.25);
  }

  private switchTo(track: MusicTrack): void {
    const t = this.ctx.currentTime;
    this.playing = track;
    this.def = track === 'off' ? null : TRACKS[track];
    this.step = 0;
    this.bar = 0;
    this.nextTime = Math.max(this.nextTime, t + 0.05);
    if (this.def) {
      const drive = this.def.drive ?? 1.5;
      this.bassShaper.curve = driveCurve(drive);
      this.leadShaper.curve = driveCurve(Math.max(1, drive * 0.7));
      this.delay.delayTime.setValueAtTime((60 / this.def.bpm / 4) * this.def.delay, t);
      this.out.gain.cancelScheduledValues(t);
      this.out.gain.setValueAtTime(0.0001, t);
      this.out.gain.exponentialRampToValueAtTime(0.9 * (this.def.gain ?? 1), t + 0.35);
    }
    this.hiss.gain.setTargetAtTime(this.def ? 0.006 : 0, t, 0.3);
  }

  // ----------------------------------------------------------------- sequencer
  private playStep(def: TrackDef, rawWhen: number, stepLen: number): void {
    const s16 = this.step % 16;
    const formIndex = Math.floor(this.bar / 4) % def.form.length;
    const section = def.form[formIndex]!;
    const barInSection = this.bar % 4;
    const when = rawWhen + (s16 % 2 === 1 ? def.swing * stepLen : 0);
    const chords = section === 'B' && def.altChords ? def.altChords : def.chords;
    const chord = chords[this.bar % chords.length]!;
    const bassNote = def.root + chord[0]!;
    const tones = chord.slice(1).map((c) => def.root + 12 + c);
    const toneAt = (i: number): number => tones[i % tones.length]! + 12 * Math.floor(i / tones.length);

    const k = this.wanted.alicorn ? 1 : this.heat;
    const L = SECTION_LAYERS[section];
    const lastBar = barInSection === 3;
    const fillBar = lastBar && (section === 'A' || section === 'B') && formIndex % 2 === 1;
    const preDrop = section === 'build' && lastBar && s16 >= 14; // a breath of silence before the drop
    const calm = def.calm && section !== 'drop';
    const hit = (pattern: string | undefined): number => {
      const c = pattern?.[s16];
      return c === 'X' ? 1 : c === 'x' ? 0.75 : 0;
    };

    // ---- drums
    if (!calm && !preDrop) {
      const halfIntro = section === 'intro' && s16 % 8 !== 0;
      let kick = L.kick && !halfIntro ? hit(def.kick) : 0;
      if (section === 'build' && lastBar && s16 % 2 === 0) kick = 0.7; // kicks speed up into the drop
      if (kick) this.kick(when, 0.9 * kick);

      if (fillBar && s16 >= 12) {
        this.tom(when, 220 - (s16 - 12) * 35, 0.55); // tom fill at the end of a phrase
      } else if (section === 'build') {
        // snare roll: quarters, eighths, then sixteenths with a crescendo
        const every = barInSection < 2 ? 4 : barInSection === 2 ? 2 : 1;
        if (s16 % every === 0) this.snare(when, 0.18 + (barInSection * 16 + s16) / 64 * 0.5);
      } else {
        const sn = L.snare ? hit(def.snare) : 0;
        if (sn) this.snare(when, 0.55 * sn);
        const cl = L.snare ? hit(def.clap) : 0;
        if (cl) this.clap(when, 0.5 * cl);
      }
      const hatHit = hit(def.hat) || (k > 0.75 && section !== 'break' ? 0.5 : 0);
      if (hatHit && !(fillBar && s16 >= 12)) this.hat(when, (0.12 + k * 0.1) * hatHit, false);
      if ((L.open || k > 0.5) && hit(def.open) && section !== 'break') this.hat(when, 0.18, true);
      if (section === 'drop' && barInSection === 0 && s16 === 0) this.crash(when);
    } else if (section === 'break' && !def.calm && s16 % 4 === 2) {
      this.hat(when, 0.05, false);
    }
    if (section === 'build' && barInSection === 0 && s16 === 0) this.riser(when, stepLen * 64);

    // ---- bass (side-chained by the kick)
    if (!preDrop) {
      const c = def.bass[s16];
      const playBass = L.bass || (section === 'break' && s16 === 0);
      if (playBass && c && c !== '.' && c !== '-') {
        const n = c === 'o' ? bassNote + 12 : c === '5' ? tones[2]! - 12 : c === '3' ? tones[1]! - 12 : bassNote;
        let len = 1;
        while (def.bass[s16 + len] === '-') len++;
        const cut = def.bassCut * (section === 'intro' ? 0.6 : 1) * (1 + k * 1.4);
        this.bass(when, midi(n), stepLen * len * 0.92, def.bassWave, cut, 0.21);
      }
    }

    // ---- pads: one chord per bar, wide and soft
    if (s16 === 0) {
      const gated = def.gate && section !== 'break' && section !== 'intro' ? def.gate : undefined;
      this.pad(when, tones.slice(0, 3).map(midi), stepLen * 16, section === 'break' || def.calm ? 0.12 : gated ? 0.14 : 0.1, def.padVoices ?? 2, gated, stepLen);
    }

    // ---- offbeat stabs (electro swing)
    if (def.stab && (L.stab || k > 0.4) && !preDrop && def.stab[s16] === 'x') {
      this.stab(when, tones.slice(0, 3).map(midi), 0.13 + k * 0.05);
    }

    // ---- arpeggio: fades in with the combo
    // combat themes always keep a driving arpeggio (it only gets brighter with the combo)
    const arpOn = L.arp || k > 0.35 || def.calm || (this.isCombat() && section !== 'intro');
    if (arpOn && !preDrop && s16 % def.arpRate === 0) {
      const idx = def.arp[(s16 / def.arpRate) % def.arp.length]!;
      if (idx >= 0) {
        const sweep = section === 'build' ? 900 + (barInSection * 16 + s16) * 120 : section === 'break' ? 1500 : 2200 + k * 5000;
        const vol = (section === 'break' ? 0.1 : 0.08) * (0.5 + k * 0.7);
        this.pluck(when, midi(toneAt(idx) + 12), stepLen * 0.9, def.arpWave, sweep, vol);
      }
    }

    // ---- lead melody: drops, or any section once the combo is high
    const leadOn = (L.lead && (k > 0.2 || !this.isCombat())) || (k > 0.65 && section !== 'break');
    if (leadOn && !preDrop) {
      const li = (this.bar % 2) * 16 + s16;
      const c = def.lead[li];
      if (c && c >= '0' && c <= '7') {
        let len = 1;
        while (def.lead[li + len] === '-') len++;
        const n = toneAt(Number(c)) + 12;
        this.lead(when, midi(n), stepLen * len, def.leadWave, 0.12 * (def.leadGain ?? 1));
        if (this.wanted.alicorn) this.lead(when, midi(n + 12), stepLen * len, 'triangle', 0.04);
      }
    }

    // ---- acid line: a squelchy 16th-note riff that hypnotises (combat themes, gets wilder with the combo)
    if (def.acid && this.isCombat() && !preDrop && section !== 'intro' && (section !== 'break' || k > 0.6) && k > 0.3) {
      const step = ACID[s16]!;
      if (step >= 0) {
        const accent = s16 % 4 === 0 || s16 === 7 || s16 === 14;
        const n = toneAt(step % 4) - 12 + (step >= 4 ? 12 : 0);
        this.acid(when, midi(n), stepLen * 0.85, 400 + k * k * 3600 + (accent ? 1400 : 0), accent ? 0.042 : 0.028);
      }
    }

    // ---- ride: constant 16th shimmer once the fight is on
    if (this.isCombat() && !calm && !preDrop && k > 0.45 && section !== 'break') this.hat(when, s16 % 4 === 2 ? 0.07 : 0.035, false);

    // ---- danger: a heartbeat under everything when only one apple is left
    if (this.wanted.danger && (s16 === 0 || s16 === 3 || s16 === 8 || s16 === 11)) this.tom(when, s16 % 8 === 0 ? 62 : 54, 0.5);

    // ---- alicorn mode: a rainbow sparkle of 32nd notes two octaves up
    if (this.wanted.alicorn) {
      for (let h = 0; h < 2; h++) {
        const n = toneAt((s16 * 2 + h) % 8) + 24;
        this.pluck(when + h * stepLen * 0.5, midi(n), stepLen * 0.4, 'triangle', 9000, 0.03);
      }
    }
  }

  private isCombat(): boolean {
    return ['lobby', 'slotHall', 'party', 'roulette', 'menagerie', 'boss'].includes(this.playing);
  }

  // ----------------------------------------------------------------- instruments
  /** 303-style acid note: a resonant low-pass that snaps shut, through the distorted lead bus. */
  private acid(when: number, freq: number, dur: number, cutoff: number, vol: number): void {
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 16;
    f.frequency.setValueAtTime(Math.min(12000, cutoff), when);
    f.frequency.exponentialRampToValueAtTime(Math.max(120, cutoff * 0.15), when + dur);
    const g = this.env(when, 0.003, vol, dur, this.leadBus);
    f.connect(g);
    this.osc('sawtooth', freq, when, dur, f);
  }

  private env(when: number, attack: number, peak: number, dur: number, target: AudioNode): GainNode {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), when + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, when + Math.max(attack + 0.01, dur));
    g.connect(target);
    return g;
  }

  private osc(type: OscillatorType, freq: number, when: number, dur: number, into: AudioNode, detune = 0): OscillatorNode {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, when);
    o.detune.value = detune;
    o.connect(into);
    o.start(when);
    o.stop(when + dur + 0.05);
    return o;
  }

  /** Puts `node` somewhere in the stereo field (-1 left .. 1 right) and returns the node to connect to. */
  private panned(pan: number, into: AudioNode): AudioNode {
    const p = this.ctx.createStereoPanner();
    p.pan.value = pan;
    p.connect(into);
    return p;
  }

  private noiseSrc(when: number, dur: number, into: AudioNode): void {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.connect(into);
    src.start(when, Math.random() * 0.5);
    src.stop(when + dur + 0.05);
  }

  private kick(when: number, vol: number): void {
    const g = this.env(when, 0.002, vol, 0.42, this.kickBus);
    const o = this.osc('sine', 165, when, 0.44, g);
    o.frequency.exponentialRampToValueAtTime(54, when + 0.12);
    const click = this.env(when, 0.001, vol * 0.5, 0.025, this.kickBus);
    this.osc('square', 1400, when, 0.025, click);
    // side-chain: everything melodic ducks under the kick and swells back
    // deep, slow release: the whole band breathes with the four-on-the-floor
    const depth = (this.def?.pump ?? 0.88) * 0.8;
    this.duck.gain.cancelScheduledValues(when);
    this.duck.gain.setValueAtTime(Math.max(0.03, 1 - depth), when);
    this.duck.gain.setTargetAtTime(1, when + 0.02, this.isCombat() ? 0.11 : 0.09);
  }

  private snare(when: number, vol: number): void {
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 2200;
    f.Q.value = 0.7;
    f.connect(this.env(when, 0.002, vol, 0.18, this.drums));
    this.noiseSrc(when, 0.2, f);
    const body = this.env(when, 0.002, vol * 0.6, 0.1, this.drums);
    const o = this.osc('triangle', 210, when, 0.1, body);
    o.frequency.exponentialRampToValueAtTime(140, when + 0.1);
    // 80s gated reverb: a big flat tail that is cut off hard
    const gate = this.ctx.createGain();
    gate.gain.setValueAtTime(vol * 0.32, when);
    gate.gain.setValueAtTime(vol * 0.3, when + 0.2);
    gate.gain.linearRampToValueAtTime(0, when + 0.23);
    const tail = this.ctx.createBiquadFilter();
    tail.type = 'bandpass';
    tail.frequency.value = 1700;
    tail.connect(gate).connect(this.drums);
    gate.connect(this.reverbSend);
    this.noiseSrc(when, 0.25, tail);
  }

  private clap(when: number, vol: number): void {
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1500;
    f.Q.value = 1.2;
    f.connect(this.drums);
    for (let i = 0; i < 3; i++) this.noiseSrc(when + i * 0.011, 0.03, this.env(when + i * 0.011, 0.001, vol, i === 2 ? 0.16 : 0.03, f));
    this.noiseSrc(when, 0.2, this.env(when, 0.001, vol * 0.3, 0.2, this.reverbSend));
  }

  private hat(when: number, vol: number, open: boolean): void {
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = open ? 4200 : 5200;
    f.connect(this.env(when, 0.001, vol * 0.7, open ? 0.24 : 0.045, this.drums));
    this.noiseSrc(when, open ? 0.26 : 0.06, f);
  }

  private tom(when: number, freq: number, vol: number): void {
    const g = this.env(when, 0.002, vol, 0.22, this.drums);
    const o = this.osc('sine', freq, when, 0.24, g);
    o.frequency.exponentialRampToValueAtTime(freq * 0.55, when + 0.2);
  }

  private crash(when: number): void {
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 4500;
    f.connect(this.env(when, 0.002, 0.28, 1.6, this.drums));
    this.noiseSrc(when, 1.7, f);
    this.noiseSrc(when, 1, this.env(when, 0.002, 0.12, 1, this.reverbSend));
  }

  private riser(when: number, dur: number): void {
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 3;
    f.frequency.setValueAtTime(300, when);
    f.frequency.exponentialRampToValueAtTime(9000, when + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(0.16, when + dur * 0.95);
    g.gain.linearRampToValueAtTime(0, when + dur);
    f.connect(g).connect(this.duck);
    this.noiseSrc(when, dur, f);
  }

  private bass(when: number, freq: number, dur: number, wave: OscillatorType, cutoff: number, vol: number): void {
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 6;
    f.frequency.setValueAtTime(Math.min(16000, cutoff * 2.6), when);
    f.frequency.exponentialRampToValueAtTime(Math.max(80, cutoff * 0.6), when + Math.min(0.25, dur));
    const g = this.env(when, 0.005, vol, dur, this.bassBus);
    f.connect(g);
    this.osc(wave, freq, when, dur, f, -9);
    this.osc(wave, freq, when, dur, f, 9);
    this.osc('sine', freq, when, dur, this.env(when, 0.005, vol * 1.3, dur, this.duck)); // clean sub under the growl
    this.osc('sine', freq / 2, when, dur, this.env(when, 0.005, vol * 0.3, dur, this.duck));
    this.osc('triangle', freq * 2, when, dur, this.env(when, 0.005, vol * 0.5, dur, this.duck)); // body
  }

  private pad(when: number, freqs: number[], dur: number, vol: number, voices: number, gate?: string, stepLen = 0): void {
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(1100, when);
    f.frequency.linearRampToValueAtTime(2800, when + dur * 0.5);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(vol, when + dur * 0.25);
    g.gain.linearRampToValueAtTime(vol * 0.7, when + dur * 0.8);
    g.gain.linearRampToValueAtTime(0.0001, when + dur * 1.05);
    // rhythmic gate ("chopped" synth chords): the pad switches on and off in time with the groove
    let out: AudioNode = g;
    if (gate && stepLen > 0) {
      const chop = this.ctx.createGain();
      chop.gain.setValueAtTime(0.0001, when);
      for (let i = 0; i < 16; i++) chop.gain.setTargetAtTime(gate[i] === 'x' ? 1 : 0.0001, when + i * stepLen, 0.006);
      g.connect(chop);
      out = chop;
    }
    f.connect(g);
    out.connect(this.duck);
    out.connect(this.reverbSend);
    // supersaw: voices spread evenly over +-18 cents (detuned voices add up like noise: sqrt level)
    const trim = this.ctx.createGain();
    trim.gain.value = Math.sqrt(2 / voices);
    trim.connect(f);
    // the supersaw voices fan out across the stereo field (wide pads like the reference tracks)
    const lanes = Array.from({ length: voices }, (_, v) => this.panned(voices === 1 ? 0 : -0.85 + (1.7 * v) / (voices - 1), trim));
    for (const fr of freqs) {
      for (let v = 0; v < voices; v++) {
        const det = voices === 1 ? 0 : -18 + (36 * v) / (voices - 1);
        this.osc('sawtooth', fr, when, dur * 1.1, lanes[v]!, det);
      }
    }
  }

  private stab(when: number, freqs: number[], vol: number): void {
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(5000, when);
    f.frequency.exponentialRampToValueAtTime(900, when + 0.12);
    const g = this.env(when, 0.003, vol, 0.16, this.duck);
    g.connect(this.reverbSend);
    f.connect(g);
    for (const fr of freqs) this.osc('square', fr, when, 0.18, f);
  }

  private pluck(when: number, freq: number, dur: number, wave: OscillatorType, cutoff: number, vol: number): void {
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 4;
    f.frequency.setValueAtTime(Math.min(18000, cutoff), when);
    f.frequency.exponentialRampToValueAtTime(Math.max(200, cutoff * 0.25), when + dur);
    const g = this.env(when, 0.003, vol, dur, this.duck);
    g.connect(this.delaySend);
    f.connect(this.panned(this.arpSide = -this.arpSide, g));
    this.osc(wave, freq, when, dur, f);
  }

  private lead(when: number, freq: number, dur: number, wave: OscillatorType, vol: number): void {
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(1400, when);
    f.frequency.exponentialRampToValueAtTime(3400, when + 0.18);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(vol, when + 0.03);
    g.gain.setValueAtTime(vol * 0.8, when + Math.max(0.03, dur - 0.05));
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur + 0.08);
    f.connect(g);
    g.connect(this.leadBus);
    g.connect(this.delaySend);
    g.connect(this.reverbSend);
    // vibrato that fades in on long notes
    const lfo = this.ctx.createOscillator();
    const depth = this.ctx.createGain();
    lfo.frequency.value = 5.5;
    depth.gain.setValueAtTime(0, when);
    depth.gain.linearRampToValueAtTime(dur > 0.3 ? 14 : 0, when + dur);
    lfo.connect(depth);
    for (const det of [-11, 0, 11]) {
      const o = this.osc(wave, freq, when, dur + 0.1, f, det);
      depth.connect(o.detune);
    }
    lfo.start(when);
    lfo.stop(when + dur + 0.15);
  }
}
