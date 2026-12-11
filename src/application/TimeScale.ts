import type { EventBus } from './EventBus';

/**
 * "Game feel" time control: tiny freezes (hit-stop) on kills and hits, and
 * slow motion for big moments. The simulation receives the scaled delta time.
 */
export class TimeScale {
  private hitStop = 0;
  private slow = 0;
  private slowScale = 1;

  constructor(bus: EventBus) {
    bus.on('enemyKilled', (e) => {
      if (e.enemy === 'discord') this.slowMo(0.25, 1.6);
      else this.freeze(0.03);
    });
    bus.on('playerHurt', () => this.freeze(0.1));
    bus.on('explosion', (e) => !e.hostile && this.freeze(0.04));
    bus.on('levelCleared', () => this.slowMo(0.3, 1.3));
    bus.on('playerDied', () => this.slowMo(0.2, 1.6));
    bus.on('streakEffect', (e) => e.effect !== 'warm' && this.slowMo(0.45, 0.35));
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
