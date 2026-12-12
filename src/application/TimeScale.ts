import type { EventBus } from './EventBus';

/**
 * "Game feel" time control: rare, short freezes (hit-stop) on heavy kills and hits, and
 * slow motion only for big moments (boss, level cleared, death, wing cleared, rare cool kills). The simulation receives the scaled delta time.
 */
/** Enemies whose death is worth a moment of slow motion (the rare, big ones). */
const BIG_GAME = new Set(['ursa']);
/** Kills that land within this window (real seconds) count as one multi-kill. */
const MULTI_WINDOW = 0.45;
/** Kills in the window that make a multi-kill. */
const MULTI_KILLS = 4;
/** Minimum real time between two "cool kill" slow-motions: they must stay rare to stay special. */
const COOL_COOLDOWN = 8;
/** Minimum real time between two hit-stops, so a crowd fight does not stutter. */
const FREEZE_COOLDOWN = 0.6;

export class TimeScale {
  private hitStop = 0;
  private slow = 0;
  private slowScale = 1;
  private clock = 0;
  private lastCool = -99;
  private readonly recentKills: number[] = [];

  constructor(private readonly bus: EventBus) {
    bus.on('enemyKilled', (e) => {
      if (e.enemy === 'discord') {
        this.slowMo(0.25, 1.6);
        this.announce(1.6, 1);
        return;
      }
      if (e.points <= 0) return; // vanished bombers, boss summons
      if (e.heavy) this.freezeLimited(0.04); // ordinary kills never stop time
      this.recentKills.push(this.clock);
      while (this.recentKills.length && this.clock - this.recentKills[0]! > MULTI_WINDOW) this.recentKills.shift();
      // a "cool kill" (rare): a four-kill burst, a big enemy, or a round combo number
      const multi = this.recentKills.length >= MULTI_KILLS;
      const big = BIG_GAME.has(e.enemy);
      const milestone = e.combo >= 20 && e.combo % 20 === 0;
      if (multi || big || milestone) this.coolKill(0.6);
    });
    bus.on('wingCleared', () => this.coolKill(0.7, true));
    bus.on('playerHurt', () => this.freezeLimited(0.06));
    bus.on('levelCleared', () => { this.slowMo(0.3, 1.3); this.announce(1.3, 1); });
    bus.on('playerDied', () => this.slowMo(0.2, 1.6));
  }

  /** Slow motion for a spectacular kill (rate-limited unless `force`). */
  /** Settings: cool-kill slow motion can be switched off. */
  coolKillsEnabled = true;

  private coolKill(seconds: number, force = false): void {
    if (!this.coolKillsEnabled) return;
    if (!force && this.clock - this.lastCool < COOL_COOLDOWN) return;
    this.lastCool = this.clock;
    this.slowMo(0.4, seconds);
    this.announce(seconds, 0.7);
  }

  /** Tells sound and HUD that time is slowing down. */
  private announce(seconds: number, strength: number): void {
    this.bus.emit({ type: 'slowMotion', seconds, strength });
  }

  freeze(seconds: number): void {
    this.hitStop = Math.max(this.hitStop, seconds);
  }

  private lastFreeze = -99;

  /** A hit-stop that is skipped when another one happened a moment ago. */
  private freezeLimited(seconds: number): void {
    if (this.clock - this.lastFreeze < FREEZE_COOLDOWN) return;
    this.lastFreeze = this.clock;
    this.freeze(seconds);
  }

  slowMo(scale: number, seconds: number): void {
    this.slow = Math.max(this.slow, seconds);
    this.slowScale = scale;
  }

  /** Converts a real frame time into simulation time. */
  update(realDt: number): number {
    this.clock += realDt;
    if (this.hitStop > 0) {
      this.hitStop -= realDt;
      return realDt * 0.02;
    }
    if (this.slow > 0) {
      this.slow -= realDt;
      return realDt * this.slowScale;
    }
    return realDt;
  }
}
