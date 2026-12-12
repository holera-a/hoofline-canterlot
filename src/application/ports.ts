/**
 * PORTS: the interfaces the application layer needs from the outside world.
 * The infrastructure layer provides the implementations (adapters), and
 * main.ts plugs them in. The application layer never
 * imports three.js, the
 * DOM, Web Audio or localStorage — it only knows these interfaces
 * (Dependency Inversion Principle).
 */
import type { LicensedCue } from '../domain/rules/soundtrack';
import type { Vec2 } from '../domain/math/geometry';
import type { RunSession } from './RunSession';
import type { Lang } from '../domain/i18n/format';
import type { Msg, MsgParams } from '../domain/i18n/msg';

/** One frame of player input, already translated to game-friendly values. */
export interface InputState {
  /** -1..1 on each axis (WASD). */
  moveX: number;
  moveZ: number;
  /** Mouse position in normalised device coordinates (-1..1). */
  pointerNdcX: number;
  pointerNdcY: number;
  /** If set, overrides the pointer (used by the autopilot bot). */
  aimWorld: Vec2 | null;
  fire: boolean;
  dash: boolean;
  kick: boolean;
  /** 0-based weapon slot pressed this frame (keys 1-5). */
  weaponSlot: number | null;
  /** +1 / -1 from the mouse wheel, 0 otherwise. */
  weaponCycle: number;
  swapWeapon: boolean;
  restart: boolean;
  pause: boolean;
  mute: boolean;
  /** Tab: toggle the blueprint (map) overlay. */
  map: boolean;
  /** Enter / Space on menus. */
  confirm: boolean;
  /** Demo-mode cheat key pressed this frame ('god', 'weapons', 'skip', 'bits') or null. */
  cheat: string | null;
}

export interface InputPort {
  /** Returns the state for this frame. One-shot buttons are true for ONE poll only. */
  poll(): InputState;
}

/** Draws the world and answers geometry questions that need the camera. */
export interface ScenePort {
  /** Mouse position (NDC) -> point on the floor, or null if the ray misses. */
  pointerToWorld(ndcX: number, ndcY: number): Vec2 | null;
  /** World point -> CSS pixel position in the game container (null if behind the camera). */
  worldToScreen(x: number, z: number): { x: number; y: number } | null;
}

/** Something that is refreshed once per rendered frame (3D scene, HUD, ...). */
export interface FrameView {
  update(session: RunSession, realDt: number, simDt: number): void;
}

export type SoundCue =
  | 'uiClick' | 'slotTick' | 'slotStop' | 'slotWin' | 'slotJackpot' | 'cardHover' | 'cardPick' | 'coin'
  /** Casino extras: a reel symbol passing the pay line, a card flipping over, the bit counter ticking. */
  | 'reelTick' | 'cardFlip' | 'countTick'
  /** Elevator transition: doors sliding, the ride hum, the arrival bell. */
  | 'liftDoors' | 'liftRide' | 'liftDing'
  /** Story: the front door, a knock. */
  | 'door' | 'knock';

/**
 * Which piece of music plays. Every location of the casino has its own theme; the
 * application layer picks the track from the run phase and the floor theme.
 */
export type MusicTrack =
  | 'off' | 'menu' | 'story' | 'casino' | 'victory' | 'gameOver'
  | 'lobby' | 'slotHall' | 'party' | 'roulette' | 'menagerie' | 'boss';

export interface MusicState {
  track: MusicTrack;
  /** The recorded ("licensed") track for this moment, if there is one; plays instead of `track` when the option is on. */
  cue?: LicensedCue;
  /** 0..1: how hot the fight is (combo). Extra layers fade in as it grows. */
  intensity: number;
  /** Alicorn mode: the rainbow layer and a faster tempo. */
  alicorn: boolean;
  /** Last apple left: a heartbeat pulses under the music. */
  danger?: boolean;
}

export interface AudioPort {
  /** Browsers only allow audio after a user gesture: call from the first click/key. */
  unlock(): void;
  toggleMute(): boolean;
  /** Current mute state (the settings screen shows it). */
  readonly muted: boolean;
  /** Master, music and effects volume (0..1 each). */
  setVolumes(master: number, music: number, sfx: number): void;
  setMusic(state: MusicState): void;
  /** Option "Licensed tracks": recorded music instead of the built-in synth soundtrack, where a recorded track exists. */
  setLicensed(on: boolean): void;
  play(cue: SoundCue): void;
}

export interface SaveData {
  highScore: number;
  bestFloor: number;
  victories: number;
  muted: boolean;
  /** Chosen language; null = not chosen yet (main.ts then uses the browser language). */
  lang: Lang | null;
  settings: GameSettings;
}

/** Player options (settings screen), saved with the save data. Volumes and shake are 0..1. */
export interface GameSettings {
  master: number;
  music: number;
  sfx: number;
  shake: number;
  /** Slow motion on cool kills. */
  slowmo: boolean;
  /** Story scenes between floors. */
  story: boolean;
  /** Play the recorded (licensed) tracks instead of the built-in soundtrack. */
  licensed: boolean;
}

export const DEFAULT_SETTINGS: GameSettings = { master: 0.8, music: 0.7, sfx: 0.9, shake: 1, slowmo: true, story: true, licensed: true };

/**
 * Turns dictionary keys into text in the current language. Implemented by `Locale`; the
 * presentation layer only knows this interface.
 */
export interface Translator {
  readonly lang: Lang;
  t(key: string, params?: MsgParams): string;
  m(message: Msg): string;
  setLang(lang: Lang): void;
  /** Called after every language change. */
  onChange(listener: (lang: Lang) => void): void;
}

export interface SaveRepository {
  load(): SaveData;
  save(data: SaveData): void;
}

export const EMPTY_SAVE: SaveData = { highScore: 0, bestFloor: 0, victories: 0, muted: false, lang: null, settings: { ...DEFAULT_SETTINGS } };
