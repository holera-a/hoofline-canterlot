import type { Enemy } from '../../domain/entities/Enemy';
import { dist } from '../../domain/math/geometry';
import type { EventBus } from '../EventBus';
import type { GameWorld } from '../GameWorld';

const SIGHT_RANGE = 18;
const SHOT_NOISE = 15;
/** An alerted enemy shouts: allies this close (and in sight) are alerted too. */
const SHOUT_RANGE = 7;

/**
 * Hotline-Miami style awareness. Guards become ALERTED when
 *  - they SEE the player (line of sight within range, not from behind), or
 *  - they HEAR something: shots, kicks, explosions or a dying ally.
 * Walls muffle sound: without a line of sight only half the distance counts.
 */
export class AlertSystem {
  private readonly unsubscribe: Array<() => void> = [];

  constructor(
    private readonly world: GameWorld,
    private readonly bus: EventBus,
  ) {
    this.unsubscribe.push(
      bus.on('shot', (e) => this.noise(e.x, e.z, SHOT_NOISE)),
      bus.on('kick', (e) => this.noise(e.x, e.z, 9)),
      bus.on('doorSlam', (e) => this.noise(e.x, e.z, 14)),
      bus.on('explosion', (e) => this.noise(e.x, e.z, 20)),
      bus.on('enemyKilled', (e) => this.noise(e.x, e.z, 8)),
    );
  }

  dispose(): void {
    for (const off of this.unsubscribe) off();
  }

  update(): void {
    const { world } = this;
    const p = world.player;
    if (!p.alive) return;
    for (const e of world.enemies) {
      if (!e.alive || e.alert === 'alerted') continue;
      const d = dist(e.pos.x, e.pos.z, p.pos.x, p.pos.z);
      if (d > SIGHT_RANGE) continue;
      if (!world.level.hasLineOfSight(e.pos.x, e.pos.z, p.pos.x, p.pos.z)) continue;
      // facing check: guards do not see directly behind them (unless very close)
      const toPlayerX = (p.pos.x - e.pos.x) / (d || 1);
      const toPlayerZ = (p.pos.z - e.pos.z) / (d || 1);
      const facingDot = e.facing.x * toPlayerX + e.facing.z * toPlayerZ;
      if (facingDot > -0.6 || d < 5) this.alert(e);
    }
  }

  /** Makes a sound at (x, z); everything that can hear it wakes up. */
  noise(x: number, z: number, radius: number): void {
    for (const e of this.world.enemies) {
      if (!e.alive || e.alert === 'alerted') continue;
      const d = dist(e.pos.x, e.pos.z, x, z);
      const muffled = !this.world.level.hasLineOfSight(e.pos.x, e.pos.z, x, z);
      if (d <= (muffled ? radius * 0.5 : radius)) this.alert(e);
    }
  }

  private alert(e: Enemy, spread = true): void {
    e.alert = 'alerted';
    e.timer = this.world.rng.range(0.1, 0.3); // a split second before the first action: they react fast
    this.bus.emit({ type: 'enemyAlerted', x: e.pos.x, z: e.pos.z });
    if (!spread) return;
    // a shout: friends who can see the alerted enemy join in a moment later
    for (const o of this.world.enemies) {
      if (!o.alive || o.alert === 'alerted' || o === e) continue;
      if (dist(o.pos.x, o.pos.z, e.pos.x, e.pos.z) > SHOUT_RANGE) continue;
      if (!this.world.level.hasLineOfSight(o.pos.x, o.pos.z, e.pos.x, e.pos.z)) continue;
      this.alert(o, false);
      o.timer += 0.2;
    }
  }
}
