import type { EventBus } from '../../application/EventBus';
import type { AudioPort, MusicMode, SoundCue } from '../../application/ports';

type Wave = OscillatorType;

/**
 * Adapter: 100% synthesized audio with the Web Audio API (no sound files).
 *  - sound effects are tiny oscillator / noise envelopes triggered by game events
 *  - the music is a step sequencer (bass + arpeggio + drums) whose intensity
 *    follows the combo
 */
export class WebAudioEngine implements AudioPort {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private noiseBuffer!: AudioBuffer;
  private muted = false;
  private readonly last = new Map<string, number>();

  // music
  private mode: MusicMode = 'off';
  private intensity = 0;
  private step = 0;
  private nextStepTime = 0;

  constructor(bus: EventBus) {
    this.listen(bus);
  }

  // ------------------------------------------------------------------ port
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    this.ctx = new Ctor();
    const compressor = this.ctx.createDynamicsCompressor();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55;
    this.master.connect(compressor).connect(this.ctx.destination);

    // one second of white noise, reused by every noise-based sound
    const len = this.ctx.sampleRate;
    this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    this.nextStepTime = this.ctx.currentTime + 0.1;
    window.setInterval(() => this.schedule(), 25);
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.55, this.ctx.currentTime, 0.02);
    return this.muted;
  }

  setMusic(mode: MusicMode, intensity: number): void {
    this.mode = mode;
    this.intensity = intensity;
  }

  play(cue: SoundCue): void {
    switch (cue) {
      case 'uiClick': this.tone(700, 0.05, 'square', 0.12, 1000); break;
      case 'slotTick': this.tone(1800, 0.025, 'square', 0.1); break;
      case 'slotStop': this.tone(300, 0.12, 'triangle', 0.3, 120); this.noise(0.06, 0.15, 3000); break;
      case 'slotWin': this.arpeggio([523, 659, 784, 1047], 0.07, 'triangle', 0.25); break;
      case 'slotJackpot': this.arpeggio([523, 659, 784, 1047, 1319, 1568, 2093], 0.075, 'square', 0.22); break;
      case 'cardHover': this.tone(900, 0.03, 'sine', 0.08); break;
      case 'cardPick': this.arpeggio([392, 523, 659], 0.06, 'triangle', 0.25); break;
      case 'coin': this.coin(); break;
    }
  }

  // ------------------------------------------------------------ primitives
  private get t(): number {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  /** Allows a sound at most once per `gap` seconds (stops machine-gun spam). */
  private throttle(name: string, gap: number): boolean {
    const now = this.t;
    if (now - (this.last.get(name) ?? -1) < gap) return false;
    this.last.set(name, now);
    return true;
  }

  private tone(freq: number, dur: number, type: Wave, vol: number, slideTo?: number, delay = 0): void {
    if (!this.ctx) return;
    const start = this.t + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), start + dur);
    gain.gain.setValueAtTime(vol, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain).connect(this.master);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  private noise(dur: number, vol: number, filterFreq: number, filterEnd?: number, type: BiquadFilterType = 'lowpass', delay = 0): void {
    if (!this.ctx) return;
    const start = this.t + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(filterFreq, start);
    if (filterEnd) filter.frequency.exponentialRampToValueAtTime(Math.max(40, filterEnd), start + dur);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(start, Math.random() * 0.5);
    src.stop(start + dur + 0.02);
  }

  private arpeggio(freqs: number[], gap: number, type: Wave, vol: number): void {
    freqs.forEach((f, i) => this.tone(f, 0.16, type, vol, undefined, i * gap));
  }

  private coin(): void {
    if (!this.throttle('coin', 0.04)) return;
    this.tone(1318, 0.07, 'square', 0.07);
    this.tone(1760, 0.14, 'square', 0.07, undefined, 0.05);
  }

  // ----------------------------------------------------------- game events
  private listen(bus: EventBus): void {
    bus.on('shot', (e) => {
      switch (e.weapon) {
        case 'horn': this.tone(1100, 0.09, 'sawtooth', 0.16, 260); break;
        case 'shotgun': this.noise(0.22, 0.45, 2400, 200); this.tone(130, 0.2, 'sawtooth', 0.35, 45); break;
        case 'smg': if (this.throttle('smg', 0.045)) this.tone(900, 0.05, 'square', 0.09, 420); break;
        case 'cannon': this.tone(220, 0.3, 'sawtooth', 0.4, 50); this.noise(0.25, 0.3, 1200, 150); break;
        case 'shoe': this.tone(500, 0.25, 'sine', 0.22, 900); break;
      }
    });
    bus.on('enemyShot', () => this.throttle('eshot', 0.06) && this.tone(380, 0.12, 'square', 0.07, 180));
    bus.on('impact', (e) => e.wall && this.throttle('wall', 0.05) && this.noise(0.05, 0.08, 4000, 1500, 'highpass'));
    bus.on('explosion', (e) => {
      this.noise(0.6, e.hostile ? 0.5 : 0.55, 1800, 80);
      this.tone(95, 0.5, 'sine', 0.6, 28);
    });
    bus.on('enemyHit', (e) => !e.killed && this.throttle('hit', 0.03) && this.tone(240, 0.05, 'square', 0.1, 120));
    bus.on('enemyKilled', (e) => {
      const base = 380 + Math.min(e.combo, 24) * 28;
      this.tone(base, 0.1, 'triangle', 0.22, base * 1.8);
      this.noise(0.12, 0.2, 3500, 500);
      if (e.enemy === 'discord') this.tone(120, 1.4, 'sawtooth', 0.5, 30);
    });
    bus.on('doorSlam', (e) => { this.noise(0.25, 0.5, 500, 80); this.tone(110, 0.3, 'square', 0.4, 50); if (e.hits > 0) this.tone(70, 0.4, 'sawtooth', 0.35, 30); });
    bus.on('enemyHealed', () => this.arpeggio([523, 659, 784], 0.07, 'sine', 0.14));
    bus.on('coverShifted', () => { this.noise(0.6, 0.45, 600, 60); this.tone(70, 0.5, 'square', 0.35, 30); });
    bus.on('enemyAlerted', () => this.throttle('alert', 0.25) && this.tone(880, 0.09, 'square', 0.09, 1175));
    bus.on('telegraph', (e) => {
      if (e.kind === 'charge') this.tone(110, 0.5, 'sawtooth', 0.22, 260);
      else if (e.kind === 'blink') this.tone(1400, 0.3, 'sine', 0.16, 500);
      else if (e.kind === 'snipe') this.tone(900, 1.2, 'sine', 0.1, 1700);
      else if (e.kind === 'slam') this.tone(80, 0.95, 'sawtooth', 0.3, 200);
      else if (e.kind === 'shift') { this.tone(90, 1.2, 'sawtooth', 0.3, 400); this.noise(0.8, 0.15, 800, 100); }
      else if (e.kind === 'fuse') this.tone(500, 0.9, 'square', 0.12, 1800);
      else if (e.kind === 'rain' || e.kind === 'summon') this.tone(200, 0.6, 'triangle', 0.25, 90);
      else this.tone(700, 0.18, 'sine', 0.14, 1100);
    });
    bus.on('playerHurt', () => {
      this.tone(160, 0.4, 'sawtooth', 0.45, 45);
      this.noise(0.3, 0.35, 2200, 200);
    });
    bus.on('shieldBlocked', () => this.tone(1500, 0.25, 'sine', 0.25, 700));
    bus.on('playerDied', () => {
      this.tone(330, 1.1, 'sawtooth', 0.4, 38);
      this.noise(0.8, 0.3, 1500, 60);
    });
    bus.on('playerRespawned', () => this.arpeggio([262, 392, 523], 0.06, 'triangle', 0.25));
    bus.on('dash', () => this.noise(0.18, 0.28, 600, 5000, 'bandpass'));
    bus.on('kick', (e) => {
      this.tone(170, 0.18, 'sine', 0.5, 45);
      this.noise(0.1, 0.25, 2500, 400);
      if (e.hits > 0) this.tone(90, 0.25, 'square', 0.3, 40);
    });
    bus.on('reflect', () => this.tone(1700, 0.15, 'triangle', 0.3, 900));
    bus.on('bitCollected', () => this.coin());
    bus.on('weaponChanged', () => this.tone(500, 0.06, 'square', 0.12, 800));
    bus.on('comboBroken', () => this.tone(300, 0.25, 'sawtooth', 0.15, 90));
    bus.on('reelsSpun', (e) => {
      for (let i = 0; i < 3; i++) this.tone(1500 + i * 150, 0.03, 'square', 0.06, undefined, i * 0.05);
      if (e.kind === 'pair') this.arpeggio([659, 784], 0.07, 'triangle', 0.18);
      if (e.kind === 'jackpot') this.arpeggio([523, 659, 784, 1047], 0.06, 'square', 0.2);
      if (e.kind === 'alicorn') this.arpeggio([262, 392, 523, 659, 784, 1047, 1319, 1568, 2093], 0.05, 'square', 0.22);
    });
    bus.on('streakEffect', (e) => e.effect !== 'warm' && this.arpeggio([392, 523, 659, 784], 0.05, 'sawtooth', 0.14));
    bus.on('levelStarted', () => this.tone(150, 0.9, 'sawtooth', 0.22, 600));
    bus.on('doorOpened', () => { this.noise(0.4, 0.3, 300, 3000, 'bandpass'); this.arpeggio([392, 587], 0.1, 'triangle', 0.25); });
    bus.on('checkpoint', () => this.arpeggio([659, 880], 0.08, 'sine', 0.22));
    bus.on('levelCleared', () => this.arpeggio([392, 494, 587, 784, 988, 1175], 0.08, 'triangle', 0.28));
    bus.on('roundStarted', () => this.arpeggio([523, 784], 0.1, 'square', 0.18));
    bus.on('rouletteSpin', () => { for (let i = 0; i < 8; i++) this.tone(900 - i * 40, 0.04, 'square', 0.1, undefined, i * 0.07); });
    bus.on('rouletteWin', () => this.arpeggio([784, 988, 1175, 1568], 0.06, 'triangle', 0.25));
    bus.on('bossAppeared', () => { this.tone(70, 1.6, 'sawtooth', 0.5, 40); this.tone(105, 1.6, 'sawtooth', 0.4, 60); });
    bus.on('casinoSpin', () => this.tone(220, 0.25, 'sawtooth', 0.3, 520));
    bus.on('cardPicked', () => this.arpeggio([392, 523, 659, 1047], 0.06, 'triangle', 0.25));
  }

  // ----------------------------------------------------------------- music
  /** Look-ahead scheduler: queues the next few 16th notes slightly in advance. */
  private schedule(): void {
    if (!this.ctx || this.mode === 'off' || this.muted) {
      if (this.ctx) this.nextStepTime = Math.max(this.nextStepTime, this.ctx.currentTime + 0.05);
      return;
    }
    const bpm = this.mode === 'casino' ? 104 : this.mode === 'menu' ? 110 : 128;
    const stepLen = 60 / bpm / 4;
    while (this.nextStepTime < this.ctx.currentTime + 0.12) {
      this.playStep(this.step, this.nextStepTime);
      this.nextStepTime += stepLen;
      this.step = (this.step + 1) % 64;
    }
  }

  private noteAt(freq: number, when: number, dur: number, type: Wave, vol: number, cutoff?: number): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, when);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    if (cutoff) {
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = cutoff;
      osc.connect(f).connect(gain);
    } else osc.connect(gain);
    gain.connect(this.master);
    osc.start(when);
    osc.stop(when + dur + 0.02);
  }

  private drum(kind: 'kick' | 'snare' | 'hat', when: number, vol: number): void {
    if (!this.ctx) return;
    if (kind === 'kick') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.frequency.setValueAtTime(160, when);
      osc.frequency.exponentialRampToValueAtTime(40, when + 0.14);
      gain.gain.setValueAtTime(vol, when);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.18);
      osc.connect(gain).connect(this.master);
      osc.start(when);
      osc.stop(when + 0.2);
    } else {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const f = this.ctx.createBiquadFilter();
      f.type = kind === 'hat' ? 'highpass' : 'bandpass';
      f.frequency.value = kind === 'hat' ? 7000 : 1800;
      const gain = this.ctx.createGain();
      const dur = kind === 'hat' ? 0.04 : 0.14;
      gain.gain.setValueAtTime(vol, when);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      src.connect(f).connect(gain).connect(this.master);
      src.start(when, Math.random() * 0.5);
      src.stop(when + dur + 0.02);
    }
  }

  private playStep(step: number, when: number): void {
    const s16 = step % 16;
    const bar = Math.floor(step / 16) % 4;
    const mode = this.mode;
    const k = this.intensity;

    // chord roots (Hz) and chord tones per bar
    const minor = [
      { root: 55, tones: [220, 262, 330, 440] },   // Am
      { root: 43.65, tones: [175, 220, 262, 349] }, // F
      { root: 65.4, tones: [262, 330, 392, 523] },  // C
      { root: 49, tones: [196, 247, 294, 392] },    // G
    ];
    const jazz = [
      { root: 65.4, tones: [262, 330, 392, 494] },  // Cmaj7
      { root: 55, tones: [220, 262, 330, 392] },    // Am7
      { root: 73.4, tones: [294, 349, 440, 523] },  // Dm7
      { root: 49, tones: [196, 247, 294, 349] },    // G7
    ];
    const chord = (mode === 'casino' ? jazz : minor)[bar]!;

    if (mode === 'menu') {
      if (s16 === 0) for (const f of chord.tones) this.noteAt(f / 2, when, 1.6, 'triangle', 0.05);
      if (s16 % 4 === 0) this.noteAt(chord.tones[(s16 / 4) % 4]! * 2, when, 0.35, 'sine', 0.06);
      if (s16 % 8 === 0) this.drum('kick', when, 0.35);
      return;
    }

    if (mode === 'casino') {
      const swing = s16 % 2 === 1 ? 0.03 : 0;
      if (s16 % 4 === 0) this.noteAt(chord.root * 2, when, 0.3, 'triangle', 0.16);
      if (s16 % 2 === 0) this.noteAt(chord.tones[(s16 / 2 + bar) % 4]! * 2, when + swing, 0.18, 'square', 0.04, 2400);
      if (s16 % 8 === 4) this.drum('snare', when, 0.1);
      if (s16 % 2 === 0) this.drum('hat', when + swing, 0.05);
      return;
    }

    // ---------------- combat ----------------
    if (s16 % 4 === 0) this.drum('kick', when, 0.5);
    if (s16 % 8 === 4) this.drum('snare', when, 0.22);
    if (k > 0.25 && s16 % 2 === 0) this.drum('hat', when, 0.06 + k * 0.05);
    if (k > 0.7 && s16 % 2 === 1) this.drum('hat', when, 0.04);
    // rolling bass on 8ths
    if (s16 % 2 === 0) this.noteAt(chord.root * (s16 % 8 === 6 ? 2 : 1), when, 0.2, 'sawtooth', 0.22, 600 + k * 900);
    // arpeggio gets louder and brighter with the combo
    if (k > 0.1 || s16 % 4 === 0) {
      const tone = chord.tones[s16 % 4]! * (s16 % 8 >= 4 ? 2 : 1);
      this.noteAt(tone, when, 0.12, 'square', 0.035 + k * 0.05, 1800 + k * 3500);
    }
    if (k > 0.5 && s16 === 0) this.noteAt(chord.tones[3]! * 2, when, 0.9, 'sawtooth', 0.04, 2500);
  }
}
