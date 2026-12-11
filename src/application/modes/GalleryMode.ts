import { msg } from '../../domain/i18n/msg';
import type { LevelMode, ModeServices } from './LevelMode';

const PINATAS = new Set(['pinata', 'goldPinata']);

/**
 * Pinkie's Party Room: pop as many piñatas as you can in a timed round.
 * Every piñata is a kill, so it also pulls the Lucky Streak lever - streaks go wild.
 */
export class GalleryMode implements LevelMode {
  complete = false;
  private round = 0;
  private roundTime = 0;
  private intermission = 1.5;
  private spawnTimer = 0;
  private crashTimer = 8;
  private popped = 0;
  private readonly roundLength: number;
  private readonly total: number;
  private readonly unsubscribe: () => void;

  constructor(private readonly s: ModeServices) {
    this.total = s.world.spec.rounds;
    this.roundLength = this.total >= 3 ? 60 : 35;
    this.unsubscribe = s.bus.on('enemyKilled', (e) => {
      if (PINATAS.has(e.enemy)) this.popped += e.enemy === 'goldPinata' ? 3 : 1;
    });
  }

  setup(): void {
    this.refresh();
  }

  update(dt: number): void {
    const { world } = this.s;
    if (this.complete) return;

    if (this.intermission > 0) {
      this.intermission -= dt;
      if (this.intermission <= 0) this.startRound();
      this.refresh();
      return;
    }

    this.roundTime -= dt;
    this.spawnTimer -= dt;
    this.crashTimer -= dt;

    const target = 5 + this.round * 3;
    const alive = world.enemies.filter((e) => e.alive && PINATAS.has(e.def.id)).length;
    if (this.spawnTimer <= 0 && alive < target) {
      this.spawnTimer = 0.55;
      const gold = world.rng.chance(0.1 + this.round * 0.04);
      const spot = world.level.pickSpawn(world.rng, world.player.pos, 9);
      this.s.enemies.spawnEnemy(gold ? 'goldPinata' : 'pinata', spot.x, spot.z, 0.35);
    }
    // gate-crashers: a few changelings from round 2 on
    if (this.round >= 2 && this.crashTimer <= 0) {
      this.crashTimer = 12 - this.round * 2;
      const spot = world.level.pickSpawn(world.rng, world.player.pos, 12);
      this.s.enemies.spawnEnemy(this.round >= 3 && world.rng.chance(0.4) ? 'mage' : 'drone', spot.x, spot.z, 0.8);
    }

    if (this.roundTime <= 0) this.endRound();
    this.refresh();
  }

  dispose(): void {
    this.unsubscribe();
  }

  private startRound(): void {
    this.round += 1;
    this.roundTime = this.roundLength;
    this.popped = 0;
    this.spawnTimer = 0;
    this.s.bus.emit({ type: 'roundStarted', round: this.round, total: this.total, label: 'round.popThemAll' });
  }

  private endRound(): void {
    const { world, combat } = this.s;
    // leftover piñatas vanish without rewards
    for (const e of world.enemies) if (PINATAS.has(e.def.id)) e.hp = 0;
    // a small round bonus (popping is its own reward: score and Lucky Streak pulls)
    combat.dropBits(world.player.pos.x, world.player.pos.z, Math.round(this.popped * 0.3));
    if (this.round >= this.total) this.complete = true;
    else this.intermission = 3.5;
  }

  private refresh(): void {
    const { world } = this.s;
    world.objective = {
      label: this.intermission > 0 ? msg('obj.getReady') : msg('obj.gallery', { round: this.round, total: this.total }),
      current: this.popped,
      target: 0,
      timer: this.intermission > 0 ? null : Math.max(0, this.roundTime),
    };
  }
}
