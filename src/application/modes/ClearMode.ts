import { msg } from '../../domain/i18n/msg';
import { ENEMIES } from '../../domain/content/enemies';
import { Enemy } from '../../domain/entities/Enemy';
import type { LevelMode, ModeServices } from './LevelMode';

/**
 * Hotline-Miami level: guards are placed in the rooms; kill them all, wing by
 * wing. Clearing a wing opens the VIP doors to the next wing and sets a checkpoint.
 */
export class ClearMode implements LevelMode {
  complete = false;
  private total = 0;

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

    this.refreshObjective();
    this.complete = world.enemiesAlive === 0 && world.pendingSpawns.length === 0;
  }

  dispose(): void {}

  private refreshObjective(): void {
    const { world } = this.s;
    const left = world.enemiesAlive;
    const wings = world.level.wings.length;
    world.objective = {
      label: msg('obj.clear', { wing: Math.min(wings, world.clearedWings.size + 1), wings }),
      current: this.total - left,
      target: this.total,
      timer: null,
    };
  }
}
