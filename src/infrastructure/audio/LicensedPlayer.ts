import type { LicensedCue } from '../../domain/rules/soundtrack';

/** File label (the part after the last underscore of the original file names) for every cue. */
const FILE: Readonly<Record<LicensedCue, string>> = {
  house: 'house', houseLate: 'houseLate', boss1: 'boss1', ending: 'ending',
  fight1: 'fight1', fight2: 'fight2', fight3: 'fight3', fight4: 'fight4',
  fight5: 'fight5', fight6: 'fight6', fight7: 'fight7', fight8: 'fight8',
};

const FADE_SECONDS = 0.8;

/**
 * Plays the recorded ("licensed") tracks. The files are NOT part of the repository: they are copied into
 * `public/licensed/` by `npm run licensed -- <folder>` (see public/licensed/README.md). A cue whose file is
 * missing or cannot be decoded is remembered as unavailable, and the caller falls back to the synth music.
 *
 * Every track is an <audio> element (streamed, not decoded into memory) routed through the engine's master
 * gain, so the master volume and mute apply. Switching tracks is a short crossfade; a track loops.
 */
export class LicensedPlayer {
  private readonly elements = new Map<LicensedCue, HTMLAudioElement>();
  private readonly gains = new Map<LicensedCue, GainNode>();
  private readonly unavailable = new Set<LicensedCue>();
  private current: LicensedCue | null = null;
  private level = 0.7;

  constructor(
    private readonly ctx: AudioContext,
    private readonly out: AudioNode,
    /** Called when a cue turns out to be unplayable, so the engine can switch back to the synth music. */
    private readonly onUnavailable: () => void,
  ) {}

  setVolume(level: number): void {
    this.level = level;
    if (this.current) this.gains.get(this.current)?.gain.setTargetAtTime(level, this.ctx.currentTime, 0.05);
  }

  /** Starts `cue`. Returns false when that track is not available (nothing is changed then). */
  play(cue: LicensedCue): boolean {
    if (this.unavailable.has(cue)) return false;
    if (this.current === cue) return true;
    this.stop();
    const el = this.element(cue);
    const gain = this.gains.get(cue)!;
    this.current = cue;
    gain.gain.cancelScheduledValues(this.ctx.currentTime);
    gain.gain.setValueAtTime(0, this.ctx.currentTime);
    gain.gain.linearRampToValueAtTime(this.level, this.ctx.currentTime + FADE_SECONDS);
    el.currentTime = 0;
    void el.play().catch(() => this.fail(cue));
    return true;
  }

  /** Fades the playing track out. */
  stop(): void {
    const cue = this.current;
    if (!cue) return;
    this.current = null;
    const el = this.elements.get(cue)!;
    const gain = this.gains.get(cue)!;
    const t = this.ctx.currentTime;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(gain.gain.value, t);
    gain.gain.linearRampToValueAtTime(0, t + FADE_SECONDS);
    window.setTimeout(() => {
      if (this.current !== cue) el.pause();
    }, FADE_SECONDS * 1000 + 100);
  }

  get playing(): LicensedCue | null {
    return this.current;
  }

  private element(cue: LicensedCue): HTMLAudioElement {
    let el = this.elements.get(cue);
    if (el) return el;
    el = new Audio(`${import.meta.env.BASE_URL}licensed/${FILE[cue]}.mp3`);
    el.loop = true;
    el.preload = 'auto';
    el.addEventListener('error', () => this.fail(cue));
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    this.ctx.createMediaElementSource(el).connect(gain).connect(this.out);
    this.elements.set(cue, el);
    this.gains.set(cue, gain);
    return el;
  }

  private fail(cue: LicensedCue): void {
    this.unavailable.add(cue);
    if (this.current === cue) {
      this.current = null;
      this.elements.get(cue)?.pause();
      this.onUnavailable();
    }
  }
}
