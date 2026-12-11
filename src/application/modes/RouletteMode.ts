import { msg } from '../../domain/i18n/msg';
import { dist } from '../../domain/math/geometry';
import type { PadColor } from '../events';
import type { BetPad } from '../GameWorld';
import type { LevelMode, ModeServices } from './LevelMode';

/**
 * Roulette Pit: stand on a coloured pad = place your bet. The ball lands on one
 * colour; the OTHER pads explode. Standing on the winner pays bits.
 */
export class RouletteMode implements LevelMode {
  complete = false;
  private spin = 0;
  private timer = 3;
  private phase: 'bet' | 'resolve' = 'bet';
  private mobTimer = 4;
  private readonly total: number;

  constructor(private readonly s: ModeServices) {
    this.total = s.world.spec.rounds;
  }

  setup(): void {
    const r = 4.4;
    this.s.world.pads = [
      { color: 'red', x: -11, z: 2, radius: r },
      { color: 'black', x: 11, z: 2, radius: r },
      { color: 'green', x: 0, z: -11, radius: r },
    ];
    this.refresh();
  }

  update(dt: number): void {
    const { world } = this.s;
    if (this.complete) return;
    this.timer -= dt;
    this.mobTimer -= dt;
    world.padCountdown = Math.max(0, this.timer);

    // the casino sends changelings to spoil your bet
    const cap = 3 + Math.floor(this.spin / 2);
    if (this.mobTimer <= 0 && world.enemiesAlive < cap) {
      this.mobTimer = 3.2;
      const spot = world.level.pickSpawn(world.rng, world.player.pos, 12);
      this.s.enemies.spawnEnemy(this.spin >= 4 && world.rng.chance(0.35) ? 'mage' : 'drone', spot.x, spot.z, 0.8);
    }

    if (this.phase === 'bet' && this.timer <= 0) this.resolve();
    else if (this.phase === 'resolve' && this.timer <= 0) {
      world.padWinner = null;
      if (this.spin >= this.total) this.complete = true;
      else {
        this.phase = 'bet';
        this.timer = this.betTime();
        this.s.bus.emit({ type: 'roundStarted', round: this.spin + 1, total: this.total, label: 'round.placeBets' });
      }
    }
    this.refresh();
  }

  dispose(): void {}

  private betTime(): number {
    const t = this.total <= 1 ? 1 : this.spin / (this.total - 1);
    return 7 - 3 * Math.min(1, t); // 7 s -> 4 s
  }

  private resolve(): void {
    const { world, bus, combat } = this.s;
    const landed: PadColor = world.rng.weighted<PadColor>(['red', 'black', 'green'], (c) => (c === 'green' ? 4 : 18));
    world.padWinner = landed;
    this.spin += 1;
    this.phase = 'resolve';
    this.timer = 2.4;
    bus.emit({ type: 'rouletteSpin', landed });

    for (const pad of world.pads) {
      if (pad.color !== landed) this.s.enemies.addHazard(pad.x, pad.z, pad.radius, 1.4);
    }
    const p = world.player;
    const winner = world.pads.find((pad) => pad.color === landed) as BetPad;
    if (p.alive && dist(p.pos.x, p.pos.z, winner.x, winner.z) < winner.radius) {
      const bits = landed === 'green' ? 80 : 25;
      combat.dropBits(winner.x, winner.z, bits);
      bus.emit({ type: 'rouletteWin', color: landed, bits, x: winner.x, z: winner.z });
    }
  }

  private refresh(): void {
    const { world } = this.s;
    world.objective = {
      label: msg(this.phase === 'bet' ? 'obj.rouletteBet' : 'obj.rouletteResult', { spin: Math.min(this.total, this.spin + (this.phase === 'bet' ? 1 : 0)), total: this.total }),
      current: this.spin,
      target: this.total,
      timer: Math.max(0, this.timer),
    };
  }
}
