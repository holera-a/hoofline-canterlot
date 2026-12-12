/**
 * Everything interesting that happens in the simulation is announced as a
 * typed event. Sound, particles, screen shake and the HUD are *listeners* -
 * the simulation never calls them directly (Observer pattern). This keeps the
 * game rules testable without a browser.
 */
import type { BuffId } from '../domain/content/buffs';
import type { EnemyId } from '../domain/content/enemies';
import type { LevelKind } from '../domain/content/levels';
import type { ThemeId } from '../domain/content/floors';
import type { WeaponId } from '../domain/content/weapons';
import type { Grade } from '../domain/rules/scoring';
import type { Reels, SpinKind, SpinResult, SymbolId } from '../domain/rules/slotmath';

export type RunPhase = 'menu' | 'story' | 'level' | 'casino' | 'gameOver' | 'victory';

export type PadColor = 'red' | 'black' | 'green';

export type GameEvent =
  // ---- combat -------------------------------------------------------------
  | { type: 'shot'; weapon: WeaponId; x: number; z: number; angle: number }
  | { type: 'enemyShot'; x: number; z: number }
  | { type: 'impact'; x: number; z: number; color: number; wall: boolean; /** A guard's shield stopped the bolt. */ shield?: boolean }
  | { type: 'explosion'; x: number; z: number; radius: number; color: number; hostile: boolean }
  | { type: 'enemyHit'; enemy: EnemyId; x: number; z: number; dirX: number; dirZ: number; damage: number; crit: boolean; killed: boolean }
  | {
      type: 'enemyKilled'; id: number; enemy: EnemyId; x: number; z: number; dirX: number; dirZ: number;
      /** True for explosions, cannon shells and other overkill: the body is torn apart. */
      heavy: boolean;
      points: number; combo: number; multiplier: number;
    }
  | { type: 'enemyHealed'; x: number; z: number; tx: number; tz: number }
  | { type: 'blinked'; fromX: number; fromZ: number; toX: number; toZ: number }
  | { type: 'enemySpawned'; enemy: EnemyId; x: number; z: number }
  | { type: 'enemyAlerted'; x: number; z: number }
  | { type: 'telegraph'; kind: 'charge' | 'aim' | 'summon' | 'rain' | 'spiral' | 'fuse' | 'shift' | 'slam' | 'blink' | 'snipe'; x: number; z: number }
  | { type: 'playerHurt'; x: number; z: number; hp: number }
  | { type: 'shieldBlocked'; x: number; z: number }
  | { type: 'playerDied'; x: number; z: number }
  | { type: 'playerRespawned'; x: number; z: number }
  | { type: 'dash'; x: number; z: number; angle: number }
  | { type: 'kick'; x: number; z: number; angle: number; hits: number }
  | { type: 'doorSlam'; id: number; x: number; z: number; hits: number }
  | { type: 'reflect'; x: number; z: number }
  | { type: 'bitCollected'; x: number; z: number; value: number }
  | { type: 'appleEaten'; x: number; z: number; hp: number }
  | { type: 'bossTalk'; boss: string; on: boolean }
  | { type: 'appleDropped'; x: number; z: number }
  | { type: 'weaponChanged'; weapon: WeaponId }
  | { type: 'comboBroken' }
  /** Time slows down for a spectacular kill (real seconds, 0..1 strength). */
  | { type: 'slowMotion'; seconds: number; strength: number }
  // ---- lucky streak (live reels) -------------------------------------------
  | { type: 'reelsSpun'; reels: Reels; kind: SpinKind }
  /** `name` / `text` are dictionary keys (domain/i18n); `params` fills the text. */
  | { type: 'streakEffect'; effect: 'warm' | 'heal' | 'bitStorm' | 'buff'; name: string; text: string; params?: Readonly<Record<string, number>>; color: number; buff: BuffId | null }
  // ---- level flow ---------------------------------------------------------
  | { type: 'levelStarted'; index: number; name: string; tagline: string; kind: LevelKind; theme: ThemeId }
  | { type: 'wingCleared'; wing: number; doorX: number; doorZ: number }
  | { type: 'doorOpened'; id: number }
  | { type: 'coverShifted'; spots: ReadonlyArray<{ x: number; z: number }> }
  | { type: 'checkpoint'; x: number; z: number }
  /** `label` is a dictionary key. */
  | { type: 'roundStarted'; round: number; total: number; label: string }
  | { type: 'rouletteSpin'; landed: PadColor }
  | { type: 'rouletteWin'; color: PadColor; bits: number; x: number; z: number }
  | { type: 'bossAppeared'; name: string; enemy: EnemyId }
  /** A boss starts a named special attack (the HUD names it); `enrage` = a new stage. */
  | { type: 'bossAttack'; enemy: EnemyId; attack: string; stage: number }
  | {
      type: 'levelCleared'; index: number; seconds: number; grade: Grade; bestCombo: number;
      damageTaken: number; kills: number;
    }
  /** Home: somepony rings the doorbell. */
  | { type: 'doorbell' }
  /** The player stepped into the golden elevator: the doors close, the casino comes next. */
  | { type: 'elevatorEntered' }
  | { type: 'phaseChanged'; phase: RunPhase }
  /** The player changed an option; main.ts hands the new values to the adapters. */
  | { type: 'settingsChanged' }
  | { type: 'runEnded'; victory: boolean; score: number; level: number; newHighScore: boolean }
  // ---- casino -------------------------------------------------------------
  | { type: 'casinoSpin'; reels: Reels; result: SpinResult; cost: number; held: readonly boolean[] }
  /** The casino view reports each reel stopping (drives the thud sounds and the screen shake). */
  | { type: 'casinoReelStopped'; index: number; symbol: SymbolId; last: boolean }
  /** All reels have stopped: the outcome is on the screen. */
  | { type: 'casinoResult'; kind: SpinKind; tier: number }
  | { type: 'cardPicked'; title: string; tier: number };

export type EventType = GameEvent['type'];
export type EventOf<T extends EventType> = Extract<GameEvent, { type: T }>;
