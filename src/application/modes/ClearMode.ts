import { msg } from '../../domain/i18n/msg';
import { ENEMIES, type EnemyId } from '../../domain/content/enemies';
import { dist } from '../../domain/math/geometry';
import { bossHealthScale } from '../../domain/rules/bossScaling';
import { Enemy } from '../../domain/entities/Enemy';
import type { LevelMode, ModeServices } from './LevelMode';

/**
 * Hotline-Miami level: guards are placed in the rooms; kill them all, wing by
 * wing. Clearing a wing opens the VIP doors to the next wing and sets a checkpoint.
 */
export class ClearMode implements LevelMode {
  complete = false;
  private total = 0;
  private bossSpawned = false;

  constructor(private readonly s: ModeServices) {}

  setup(): void {
    const { world } = this.s;
    for (const p of world.level.placements) {
      const e = new Enemy(world.newId(), ENEMIES[p.enemy], p.x, p.z, world.spec.difficulty);
      e.room = p.room;
      e.waypoints = p.patrol.map((v) => ({ ...v }));
      e.alert = e.waypoints.length > 0 ? 'patrol' : 'idle';
      const a = world.rng.range(0, Math.PI * 2);
      e.facing.x = Math.cos(a);
      e.facing.z = Math.sin(a);
      e.timer = world.rng.range(0.5, 3);
      world.enemies.push(e);
    }
    this.total = world.enemies.length;
    this.refreshObjective();
  }

  update(): void {
    const { world, bus } = this.s;
    const { level } = world;

    for (const wing of level.wings) {
      if (world.clearedWings.has(wing.id)) continue;
      const wingRooms = new Set(wing.rooms);
      const alive = world.enemies.some((e) => e.alive && wingRooms.has(e.room));
      if (alive) continue;
      world.clearedWings.add(wing.id);

      for (const door of level.doors) {
        if (door.vip && door.unlockWing === wing.id && !door.open) {
          level.openDoor(door.id);
          const cx = (door.box.minX + door.box.maxX) / 2;
          const cz = (door.box.minZ + door.box.maxZ) / 2;
          world.checkpoint.x = cx;
          world.checkpoint.z = cz;
          bus.emit({ type: 'doorOpened', id: door.id });
          bus.emit({ type: 'wingCleared', wing: wing.id, doorX: cx, doorZ: cz });
          bus.emit({ type: 'checkpoint', x: cx, z: cz });
        }
      }
    }

    // the building is clear: the floor boss walks in (once)
    const clear = world.enemiesAlive === 0 && world.pendingSpawns.length === 0;
    if (clear && world.spec.boss && !this.bossSpawned) this.spawnBoss(world.spec.boss);

    this.refreshObjective();
    this.complete = world.enemiesAlive === 0 && world.pendingSpawns.length === 0 && (!world.spec.boss || this.bossSpawned);
  }

  /** The floor boss enters in the largest room of the last wing (its arena), away from the player. */
  private spawnBoss(id: EnemyId): void {
    const { world, bus } = this.s;
    this.bossSpawned = true;
    const level = world.level;
    const lastWing = level.wings.reduce((a, b) => (b.depth > a.depth ? b : a), level.wings[0]!);
    const p = world.player.pos;
    const score = (r: (typeof level.rooms)[number]): number => {
      const area = (r.rect.maxX - r.rect.minX) * (r.rect.maxZ - r.rect.minZ);
      const cx = (r.rect.minX + r.rect.maxX) / 2;
      const cz = (r.rect.minZ + r.rect.maxZ) / 2;
      return area + (lastWing.rooms.includes(r.id) ? 400 : 0) + Math.min(dist(cx, cz, p.x, p.z), 14) * 8;
    };
    const arena = [...level.rooms].sort((a, b) => score(b) - score(a))[0]!;
    const spot = { x: (arena.rect.minX + arena.rect.maxX) / 2, z: (arena.rect.minZ + arena.rect.maxZ) / 2 };
    level.resolveCircle(spot, ENEMIES[id].radius);
    const hp = world.spec.difficulty * bossHealthScale(world.player) * (world.spec.quick ? 0.4 : 1);
    const boss = new Enemy(world.newId(), ENEMIES[id], spot.x, spot.z, hp);
    boss.alert = 'alerted';
    boss.room = arena.id;
    boss.timer = 2.2; // a moment to see it before the first attack
    world.enemies.push(boss);
    world.boss = boss;
    bus.emit({ type: 'enemySpawned', enemy: id, x: spot.x, z: spot.z });
    bus.emit({ type: 'bossAppeared', name: ENEMIES[id].name, enemy: id });
  }

  dispose(): void {}

  private refreshObjective(): void {
    const { world } = this.s;
    const left = world.enemiesAlive;
    const wings = world.level.wings.length;
    if (world.boss) {
      world.objective = { label: msg(`enemy.${world.boss.def.id}.name`), current: world.boss.hp, target: world.boss.maxHp, timer: null };
      return;
    }
    world.objective = {
      label: msg('obj.clear', { wing: Math.min(wings, world.clearedWings.size + 1), wings }),
      current: this.total - left,
      target: this.total,
      timer: null,
    };
  }
}
