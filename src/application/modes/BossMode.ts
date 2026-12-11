import { msg } from '../../domain/i18n/msg';
import { ENEMIES } from '../../domain/content/enemies';
import { Enemy } from '../../domain/entities/Enemy';
import type { LevelMode, ModeServices } from './LevelMode';

/** Discord's Vault: one big boss fight. The level is won when Discord falls. */
export class BossMode implements LevelMode {
  complete = false;

  constructor(private readonly s: ModeServices) {}

  setup(): void {
    const { world, bus } = this.s;
    // Quick runs use a much weaker Discord so the fight stays short.
    const hpScale = world.spec.difficulty * (world.spec.rounds >= 3 ? 1 : 0.35);
    const boss = new Enemy(world.newId(), ENEMIES.discord, 0, -10, hpScale);
    boss.alert = 'alerted';
    boss.timer = 2.5;
    world.enemies.push(boss);
    world.boss = boss;
    bus.emit({ type: 'bossAppeared', name: ENEMIES.discord.name });
  }

  update(): void {
    const { world } = this.s;
    const boss = world.boss;
    world.objective = {
      label: msg('enemy.discord.name'),
      current: boss ? boss.hp : 0,
      target: boss ? boss.maxHp : 1,
      timer: null,
    };
    if (!boss && world.enemiesAlive === 0) this.complete = true;
  }

  dispose(): void {}
}
