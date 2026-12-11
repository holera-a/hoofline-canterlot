import type { EventBus } from './EventBus';

/**
 * "Game feel" time control: tiny freezes (hit-stop) on kills and hits, and
 * slow motion for big moments. The simulation receives the scaled delta time.
 */
/** Enemies whose death is always worth a moment of slow motion. */
const BIG_GAME = new Set(['ursa', 'guard', 'wolf']);
/** Kills that land within this window (real seconds) count as one multi-kill. */
const MULTI_WINDOW = 0.35;
/** Minimum real time between two "cool kill" slow-motions, so they stay special. */
const COOL_COOLDOWN = 1.4;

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
      this.freeze(e.heavy ? 0.06 : 0.035);
      this.recentKills.push(this.clock);
      while (this.recentKills.length && this.clock - this.recentKills[0]! > MULTI_WINDOW) this.recentKills.shift();
      // a "cool kill": a multi-kill, a big enemy, a heavy overkill in a combo, or a round combo number
      const multi = this.recentKills.length >= 3;
      const big = BIG_GAME.has(e.enemy);
      const milestone = e.combo >= 10 && e.combo % 10 === 0;
      const brutal = e.heavy && e.combo >= 4;
      if (multi || big || milestone || brutal) this.coolKill(multi || milestone ? 0.85 : 0.55);
    });
    bus.on('wingCleared', () => this.coolKill(0.9, true));
    bus.on('playerHurt', () => this.freeze(0.1));
    bus.on('explosion', (e) => !e.hostile && this.freeze(0.04));
    bus.on('levelCleared', () => { this.slowMo(0.3, 1.3); this.announce(1.3, 1); });
    bus.on('playerDied', () => this.slowMo(0.2, 1.6));
    bus.on('streakEffect', (e) => e.effect !== 'warm' && this.slowMo(0.45, 0.35));
  }

  /** Slow motion for a spectacular kill (rate-limited unless `force`). */
  /** Settings: cool-kill slow motion can be switched off. */
  coolKillsEnabled = true;

  private coolKill(seconds: number, force = false): void {
    if (!this.coolKillsEnabled) return;
    if (!force && this.clock - this.lastCool < COOL_COOLDOWN) return;
    this.lastCool = this.clock;
    this.slowMo(0.28, seconds);
    this.announce(seconds, 0.7);
  }

  /** Tells sound and HUD that time is slowing down. */
  private announce(seconds: number, strength: number): void {
    this.bus.emit({ type: 'slowMotion', seconds, strength });
  }

  freeze(seconds: number): void {
    this.hitStop = Math.max(this.hitStop, seconds);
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
