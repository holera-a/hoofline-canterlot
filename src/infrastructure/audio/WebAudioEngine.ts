import type { EventBus } from '../../application/EventBus';
import type { AudioPort, MusicState, SoundCue } from '../../application/ports';
import { LicensedPlayer } from './LicensedPlayer';
import { MusicEngine } from './MusicEngine';

type Wave = OscillatorType;

/**
 * Adapter: synthesized audio with the Web Audio API; the optional recorded ("licensed") music files are played by LicensedPlayer.
 *  - sound effects are tiny oscillator / noise envelopes triggered by game events
 *  - the music is a synthesizer band (see MusicEngine and tracks.ts): one theme per
 *    location, layers that fade in with the combo, builds and drops
 */
export class WebAudioEngine implements AudioPort {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  /** Sound effects go through a soft-clipping drive: louder, punchier, never harsh. */
  private sfx!: AudioNode;
  private noiseBuffer!: AudioBuffer;
  private mutedFlag = false;
  private volumes = { master: 0.8, music: 0.7, sfx: 0.9 };
  private sfxGain: GainNode | null = null;
  private readonly last = new Map<string, number>();

  private music: MusicEngine | null = null;
  private licensedPlayer: LicensedPlayer | null = null;
  private licensedOn = true;
  private musicState: MusicState = { track: 'off', intensity: 0, alicorn: false };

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
    this.master.gain.value = this.masterLevel;
    this.master.connect(compressor).connect(this.ctx.destination);
    const sfxIn = this.ctx.createGain();
    sfxIn.gain.value = 1.25;
    const shaper = this.ctx.createWaveShaper();
    shaper.curve = softClip(2.2);
    shaper.oversample = '2x';
    const sfxOut = this.ctx.createGain();
    sfxOut.gain.value = 0.85;
    this.sfxGain = sfxIn;
    sfxIn.gain.value = 1.25 * this.volumes.sfx;
    sfxIn.connect(shaper).connect(sfxOut).connect(this.master);
    this.sfx = sfxIn;

    // one second of white noise, reused by every noise-based sound
    const len = this.ctx.sampleRate;
    this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    this.music = new MusicEngine(this.ctx, this.master, this.noiseBuffer);
    this.music.setVolume(this.volumes.music);
    this.licensedPlayer = new LicensedPlayer(this.ctx, this.master, () => this.applyMusic());
    this.licensedPlayer.setVolume(this.volumes.music);
    this.applyMusic();
    window.setInterval(() => this.music?.schedule(this.mutedFlag || this.volumes.master === 0), 25);
  }

  get muted(): boolean {
    return this.mutedFlag;
  }

  private get masterLevel(): number {
    return this.mutedFlag ? 0 : 0.7 * this.volumes.master;
  }

  toggleMute(): boolean {
    this.mutedFlag = !this.mutedFlag;
    if (this.ctx) this.master.gain.setTargetAtTime(this.masterLevel, this.ctx.currentTime, 0.02);
    return this.mutedFlag;
  }

  setVolumes(master: number, music: number, sfx: number): void {
    this.volumes = { master, music, sfx };
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.masterLevel, t, 0.03);
    this.sfxGain?.gain.setTargetAtTime(1.25 * sfx, t, 0.03);
    this.music?.setVolume(music);
    this.licensedPlayer?.setVolume(music);
  }

  setMusic(state: MusicState): void {
    this.musicState = state;
    this.applyMusic();
  }

  setLicensed(on: boolean): void {
    if (this.licensedOn === on) return;
    this.licensedOn = on;
    this.applyMusic();
  }

  /** Recorded track when the option is on and the file exists, the synth band otherwise. */
  private applyMusic(): void {
    const state = this.musicState;
    const cue = this.licensedOn ? state.cue : undefined;
    if (cue && this.licensedPlayer?.play(cue)) {
      this.music?.set({ ...state, track: 'off' });
      return;
    }
    this.licensedPlayer?.stop();
    this.music?.set(state);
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
      case 'reelTick': if (this.throttle('reelTick', 0.03)) this.tone(2400 + Math.random() * 300, 0.018, 'square', 0.05); break;
      case 'cardFlip': this.noise(0.12, 0.25, 1500, 6000, 'bandpass'); this.tone(600, 0.08, 'triangle', 0.12, 1200); break;
      case 'liftDoors': this.noise(0.7, 0.35, 300, 1400, 'bandpass'); this.thump(90, 50, 0.25, 0.5, 0.62); this.crack(0.3, 0.03, 1500); break;
      case 'liftRide': this.tone(55, 0.9, 'sawtooth', 0.12, 75); this.noise(0.9, 0.18, 400, 900, 'bandpass'); break;
      case 'liftDing': this.tone(1568, 1.2, 'sine', 0.22); this.tone(1175, 1.4, 'sine', 0.18, undefined, 0.18); this.tone(3136, 0.5, 'sine', 0.05); break;
      case 'door': this.noise(0.5, 0.25, 500, 1400, 'bandpass'); this.tone(180, 0.4, 'sawtooth', 0.06, 120); this.thump(110, 60, 0.12, 0.3, 0.42); break;
      case 'knock': for (let i = 0; i < 3; i++) { this.thump(160, 80, 0.08, 0.7, i * 0.17); this.crack(0.25, 0.02, 1200); } break;
      case 'countTick': if (this.throttle('count', 0.035)) this.tone(1900, 0.03, 'square', 0.06, 2300); break;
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
    osc.connect(gain).connect(this.sfx);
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
    src.connect(filter).connect(gain).connect(this.sfx);
    src.start(start, Math.random() * 0.5);
    src.stop(start + dur + 0.02);
  }

  /** A low sine that drops in pitch: the "body" that makes a hit feel heavy. */
  private thump(from: number, to: number, dur: number, vol: number, delay = 0): void {
    this.tone(from, dur, 'sine', vol, to, delay);
  }

  /** A very short burst of bright noise: the transient "crack" at the start of a shot or hit. */
  private crack(vol: number, dur = 0.03, freq = 3000): void {
    this.noise(dur, vol, freq, freq * 0.5, 'highpass');
  }

  /** Spent casings bouncing on the floor a moment after the shot. */
  private shell(vol: number): void {
    const d = 0.18 + Math.random() * 0.08;
    this.tone(3800 + Math.random() * 900, 0.05, 'sine', 0.08 * vol, undefined, d);
    this.tone(4300 + Math.random() * 900, 0.04, 'sine', 0.06 * vol, undefined, d + 0.09);
    this.tone(4000 + Math.random() * 900, 0.03, 'sine', 0.04 * vol, undefined, d + 0.15);
  }

  /** Every kind of enemy dies with its own sound. */
  private deathVoice(enemy: string): void {
    switch (enemy) {
      case 'drone': case 'sniper': case 'medic': case 'mage':
        // changelings: an insect buzz that chokes off
        this.tone(enemy === 'mage' ? 260 : 340, 0.22, 'sawtooth', 0.18, 90, 0.02);
        this.tone(enemy === 'mage' ? 268 : 351, 0.22, 'square', 0.08, 95, 0.02);
        break;
      case 'wolf':
        // splintering timber
        this.noise(0.3, 0.5, 900, 150, 'bandpass', 0.02);
        this.crack(0.5, 0.05, 1200);
        this.tone(200, 0.3, 'sawtooth', 0.2, 70, 0.04);
        break;
      case 'guard':
        // armour clattering to the floor
        this.tone(900, 0.3, 'triangle', 0.22, 760);
        this.tone(1340, 0.24, 'triangle', 0.15, 1200, 0.12);
        this.tone(700, 0.2, 'triangle', 0.15, 600, 0.22);
        break;
      case 'ursa':
        // a dying roar
        this.tone(140, 0.9, 'sawtooth', 0.35, 45);
        this.tone(150, 0.9, 'sawtooth', 0.25, 48);
        this.noise(0.8, 0.4, 700, 90, 'lowpass');
        break;
      case 'windigo':
        // an icy shatter
        this.noise(0.35, 0.4, 7000, 2500, 'highpass');
        for (let i = 0; i < 5; i++) this.tone(2600 + Math.random() * 2400, 0.08, 'sine', 0.08, undefined, i * 0.03);
        break;
      case 'bomber':
        this.tone(900, 0.12, 'square', 0.15, 2400);
        break;
      case 'pinata': case 'goldPinata':
        // pop! and a little party horn
        this.crack(0.55, 0.04, 2600);
        this.tone(enemy === 'goldPinata' ? 880 : 660, 0.14, 'square', 0.12, enemy === 'goldPinata' ? 1320 : 990, 0.03);
        break;
    }
  }

  /** Every fifth kill of a combo answers with a rising stinger (higher every time). */
  private comboStinger(combo: number): void {
    const step = Math.min(8, combo / 5);
    const base = 392 * 2 ** (step / 12 * 2);
    this.tone(base, 0.12, 'sawtooth', 0.16);
    this.tone(base * 1.5, 0.12, 'sawtooth', 0.12, undefined, 0.07);
    this.tone(base * 2, 0.3, 'square', 0.12, base * 2.02, 0.14);
    if (combo >= 20) this.thump(110, 40, 0.3, 0.6, 0.14);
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
        case 'horn':
          // a heavy magic cannon: sharp crack, a falling zap, a deep body thump and a short tail
          this.crack(0.55, 0.035, 3200);
          this.tone(1400, 0.16, 'sawtooth', 0.28, 180);
          this.tone(700, 0.22, 'square', 0.14, 90);
          this.thump(210, 42, 0.2, 0.95);
          this.noise(0.25, 0.3, 2400, 300, 'lowpass', 0.02);
          this.tone(2600, 0.3, 'sine', 0.05, 900, 0.04);
          break;
        case 'shotgun':
          this.shell(0.45);
          this.crack(0.8, 0.05, 1800);
          this.noise(0.38, 0.85, 3200, 140);
          this.thump(130, 35, 0.32, 1);
          this.tone(140, 0.24, 'sawtooth', 0.4, 40);
          this.noise(0.12, 0.3, 900, 200, 'lowpass', 0.22); // pump
          break;
        case 'smg':
          if (!this.throttle('smg', 0.04)) break;
          if (this.throttle('smgShell', 0.12)) this.shell(0.25);
          this.crack(0.28, 0.025, 2800);
          this.tone(820, 0.06, 'square', 0.14, 380);
          this.thump(160, 60, 0.06, 0.4);
          break;
        case 'cannon':
          this.thump(95, 28, 0.55, 1.1);
          this.crack(0.6, 0.06, 1200);
          this.noise(0.45, 0.6, 1400, 90);
          this.tone(240, 0.4, 'sawtooth', 0.4, 45);
          break;
        case 'shoe':
          this.crack(0.25, 0.03, 4000);
          this.tone(480, 0.28, 'sine', 0.3, 950);
          this.thump(150, 60, 0.1, 0.4);
          break;
      }
    });
    bus.on('enemyShot', () => this.throttle('eshot', 0.06) && this.tone(380, 0.12, 'square', 0.07, 180));
    bus.on('impact', (e) => {
      if (e.shield) {
        // a bolt rings off a Royal Guard shield
        if (!this.throttle('clang', 0.05)) return;
        this.tone(1250, 0.25, 'triangle', 0.22, 1150);
        this.tone(1870, 0.18, 'sine', 0.12, 1800);
        this.crack(0.3, 0.02, 5000);
        return;
      }
      if (!e.wall || !this.throttle('wall', 0.05)) return;
      this.crack(0.22, 0.04, 3500);
      this.noise(0.08, 0.25, 2200, 500);
      this.thump(260, 120, 0.05, 0.2);
    });
    bus.on('explosion', (e) => {
      this.thump(120, 24, 0.95, 1.2);
      this.crack(0.8, 0.07, 1500);
      this.noise(1, e.hostile ? 0.75 : 0.9, 2600, 55);
      this.tone(70, 0.8, 'sawtooth', 0.4, 22);
      this.noise(0.5, 0.25, 6000, 1500, 'highpass', 0.05); // debris
    });
    bus.on('enemyHit', (e) => {
      if (e.killed || !this.throttle('hit', 0.025)) return;
      // a meaty thwack: low punch + filtered smack, louder on crits
      const k = e.crit ? 1.4 : 1;
      this.thump(230, 85, 0.08, 0.5 * k);
      this.noise(0.07, 0.4 * k, 2400, 400);
      if (e.crit) this.tone(1600, 0.06, 'square', 0.12, 2400);
    });
    bus.on('enemyKilled', (e) => {
      const base = 380 + Math.min(e.combo, 24) * 28;
      // crunch + splat + bass punch; heavy kills tear things apart
      this.thump(150, 38, 0.24, 0.95);
      this.crack(0.5, 0.04, 2500);
      this.noise(0.22, 0.6, 3200, 260);
      this.tone(base, 0.1, 'triangle', 0.18, base * 1.8, 0.03);
      if (e.heavy) {
        this.noise(0.4, 0.55, 1200, 120, 'lowpass', 0.02);
        this.thump(80, 24, 0.4, 0.8, 0.02);
      }
      this.deathVoice(e.enemy);
      if (e.points > 0 && e.combo >= 5 && e.combo % 5 === 0) this.comboStinger(e.combo);
      if (e.enemy === 'discord') this.tone(120, 1.4, 'sawtooth', 0.5, 30);
    });
    bus.on('doorSlam', (e) => { this.noise(0.25, 0.5, 500, 80); this.tone(110, 0.3, 'square', 0.4, 50); if (e.hits > 0) this.tone(70, 0.4, 'sawtooth', 0.35, 30); });
    bus.on('enemyHealed', () => this.arpeggio([523, 659, 784], 0.07, 'sine', 0.14));
    bus.on('coverShifted', () => { this.noise(0.6, 0.45, 600, 60); this.tone(70, 0.5, 'square', 0.35, 30); });
    bus.on('enemyAlerted', () => {
      // a sharp two-note stinger: "they saw you"
      if (!this.throttle('alert', 0.3)) return;
      this.tone(880, 0.07, 'square', 0.13, 1175);
      this.tone(1320, 0.09, 'square', 0.1, 1760, 0.07);
    });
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
    bus.on('dash', () => {
      this.noise(0.22, 0.5, 500, 6000, 'bandpass');
      this.thump(120, 60, 0.12, 0.35);
    });
    bus.on('kick', (e) => {
      this.thump(190, 40, 0.2, 0.9);
      this.noise(0.1, 0.25, 2500, 400);
      if (e.hits > 0) this.tone(90, 0.25, 'square', 0.3, 40);
    });
    bus.on('reflect', () => this.tone(1700, 0.15, 'triangle', 0.3, 900));
    bus.on('bitCollected', () => this.coin());
    bus.on('appleDropped', () => {
      this.thump(260, 140, 0.08, 0.3);
      this.tone(880, 0.12, 'triangle', 0.12, 1320);
    });
    bus.on('appleEaten', () => {
      // a wet crunch, then a warm rising chime
      this.noise(0.09, 0.55, 3200, 1200, 'bandpass');
      this.crack(0.3, 0.03, 2600);
      this.noise(0.07, 0.4, 2400, 900, 'bandpass', 0.08);
      this.arpeggio([523, 659, 784, 1047], 0.055, 'triangle', 0.28);
    });
    bus.on('weaponChanged', () => {
      // a mechanical rack: clack - clack
      this.crack(0.35, 0.03, 2200);
      this.thump(320, 160, 0.05, 0.25);
      this.crack(0.3, 0.035, 1600);
      this.tone(500, 0.06, 'square', 0.1, 800, 0.08);
      this.noise(0.04, 0.3, 2400, 900, 'bandpass', 0.09);
    });
    bus.on('slowMotion', (e) => {
      // time bends: a deep falling whoosh, a heartbeat, and the music sinks under water
      this.thump(90, 30, 0.5, 0.9 * e.strength);
      this.tone(600, Math.min(1.4, e.seconds), 'sawtooth', 0.16 * e.strength, 60);
      this.noise(Math.min(1.4, e.seconds), 0.35 * e.strength, 5000, 150, 'bandpass');
      this.thump(70, 35, 0.18, 0.6 * e.strength, e.seconds * 0.45);
      this.music?.slowMotion(e.seconds);
    });
    bus.on('comboBroken', () => this.tone(300, 0.25, 'sawtooth', 0.15, 90));
    bus.on('reelsSpun', (e) => {
      for (let i = 0; i < 3; i++) this.tone(1500 + i * 150, 0.03, 'square', 0.06, undefined, i * 0.05);
      if (e.kind === 'pair') this.arpeggio([659, 784], 0.07, 'triangle', 0.18);
      if (e.kind === 'jackpot') this.arpeggio([523, 659, 784, 1047], 0.06, 'square', 0.2);
      if (e.kind === 'alicorn') this.arpeggio([262, 392, 523, 659, 784, 1047, 1319, 1568, 2093], 0.05, 'square', 0.22);
    });
    bus.on('streakEffect', (e) => e.effect !== 'warm' && this.arpeggio([392, 523, 659, 784], 0.05, 'sawtooth', 0.14));
    bus.on('levelStarted', () => this.tone(150, 0.9, 'sawtooth', 0.22, 600));
    bus.on('doorbell', () => { this.tone(988, 0.5, 'sine', 0.3); this.tone(784, 0.8, 'sine', 0.3, undefined, 0.35); this.tone(1976, 0.3, 'sine', 0.05); });
    bus.on('doorOpened', () => { this.noise(0.4, 0.3, 300, 3000, 'bandpass'); this.arpeggio([392, 587], 0.1, 'triangle', 0.25); });
    bus.on('checkpoint', () => this.arpeggio([659, 880], 0.08, 'sine', 0.22));
    bus.on('levelCleared', () => this.arpeggio([392, 494, 587, 784, 988, 1175], 0.08, 'triangle', 0.28));
    bus.on('roundStarted', () => this.arpeggio([523, 784], 0.1, 'square', 0.18));
    bus.on('rouletteSpin', () => { for (let i = 0; i < 8; i++) this.tone(900 - i * 40, 0.04, 'square', 0.1, undefined, i * 0.07); });
    bus.on('rouletteWin', () => this.arpeggio([784, 988, 1175, 1568], 0.06, 'triangle', 0.25));
    bus.on('bossAttack', (e) => {
      // a brass stab announces every special attack, a low growl a new stage
      if (e.attack === 'enrage') { this.tone(70, 0.9, 'sawtooth', 0.4, 35); this.noise(0.6, 0.4, 800, 80); return; }
      this.tone(330, 0.12, 'sawtooth', 0.18, 300);
      this.tone(495, 0.18, 'square', 0.12, 470, 0.08);
    });
    bus.on('bossAppeared', () => { this.tone(70, 1.6, 'sawtooth', 0.5, 40); this.tone(105, 1.6, 'sawtooth', 0.4, 60); });
    bus.on('casinoSpin', () => {
      // lever clunk + the motor whirring up
      this.noise(0.12, 0.5, 900, 200);
      this.tone(90, 0.18, 'square', 0.35, 50);
      this.tone(140, 0.6, 'sawtooth', 0.14, 520, 0.05);
      this.noise(0.7, 0.12, 400, 3000, 'bandpass', 0.05);
    });
    bus.on('casinoReelStopped', (e) => {
      // a heavy mechanical thud, the last reel hits hardest
      const k = e.last ? 1.4 : 1;
      this.tone(e.last ? 70 : 95 + e.index * 12, 0.28, 'sine', 0.55 * k, 35);
      this.noise(0.09, 0.35 * k, 2600, 300);
      this.tone(1300 + e.index * 220, 0.06, 'square', 0.08);
    });
    bus.on('casinoResult', (e) => {
      if (e.kind === 'mixed') { this.tone(330, 0.2, 'triangle', 0.18, 220); return; }
      if (e.kind === 'pair') { this.arpeggio([523, 659, 784, 1047], 0.08, 'square', 0.18); return; }
      // jackpot: a brass fanfare + bell shower; alicorn adds a rising rainbow glissando
      const brass = [523, 523, 659, 784, 1047];
      brass.forEach((f, i) => { this.tone(f, 0.22, 'sawtooth', 0.2, undefined, i * 0.11); this.tone(f * 1.5, 0.22, 'square', 0.07, undefined, i * 0.11); });
      this.tone(1047, 0.9, 'sawtooth', 0.18, undefined, 0.55);
      this.tone(1319, 0.9, 'square', 0.08, undefined, 0.55);
      for (let i = 0; i < 18; i++) this.tone(2000 + Math.random() * 2400, 0.12, 'sine', 0.06, undefined, 0.5 + i * 0.06);
      if (e.kind === 'alicorn') for (let i = 0; i < 24; i++) this.tone(262 * 2 ** (i / 8), 0.14, 'triangle', 0.12, undefined, 1.2 + i * 0.045);
    });
    bus.on('cardPicked', () => this.arpeggio([392, 523, 659, 1047], 0.06, 'triangle', 0.25));
  }
}

/** tanh-style soft clipping curve for a WaveShaperNode. */
export function softClip(drive: number): Float32Array<ArrayBuffer> {
  const n = 1024;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  const norm = Math.tanh(drive);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * drive) / norm;
  }
  return curve;
}
