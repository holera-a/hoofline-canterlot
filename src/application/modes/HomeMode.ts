import { ENEMIES } from '../../domain/content/enemies';
import { Enemy } from '../../domain/entities/Enemy';
import { dist } from '../../domain/math/geometry';
import { msg } from '../../domain/i18n/msg';
import { parcelWear } from '../../domain/content/story';
import type { LevelMode, ModeServices } from './LevelMode';

/** Seconds at home before the doorbell rings, and between rings. */
const FIRST_RING = 3.2;
const RING_AGAIN = 7;
/** How close to the door the player has to walk to open it. */
const DOOR_REACH = 3.4;

/**
 * Lucky's cottage between floors (Hotline Miami style): the player walks around the living room,
 * the doorbell rings, the player walks to the front door, it opens, the mail pony is outside and the
 * dialogue begins (`GameWorld.storyTrigger`, read by RunSession). No shooting at home.
 */
export class HomeMode implements LevelMode {
  /** A home is never "cleared": RunSession moves on after the dialogue. */
  complete = false;
  private bell = FIRST_RING;
  private rang = false;

  constructor(private readonly s: ModeServices) {}

  setup(): void {
    const { world } = this.s;
    const door = world.level.doors[0]!;
    const x = door.box.maxX + 2.2;
    const z = (door.box.minZ + door.box.maxZ) / 2;
    const parcel = new Enemy(world.newId(), ENEMIES.postmare, x, z);
    parcel.alert = 'idle';
    parcel.variant = parcelWear(world.spec.index); // she comes back more battered after every floor
    parcel.facing.x = -1;
    parcel.facing.z = 0;
    world.enemies.push(parcel);
    world.objective = { label: msg('obj.home'), current: 0, target: 0, timer: null };
  }

  update(dt: number): void {
    const { world, bus } = this.s;
    const p = world.player;
    p.fireCooldown = Math.max(p.fireCooldown, 0.3); // the horn stays quiet at home
    if (world.storyTrigger) return;
    this.bell -= dt;
    if (this.bell <= 0) {
      this.bell = RING_AGAIN;
      this.rang = true;
      bus.emit({ type: 'doorbell' });
      world.objective = { label: msg('obj.answerDoor'), current: 0, target: 0, timer: null };
    }
    const door = world.level.doors[0]!;
    const dx = (door.box.minX + door.box.maxX) / 2;
    const dz = (door.box.minZ + door.box.maxZ) / 2;
    if (this.rang && dist(p.pos.x, p.pos.z, dx, dz) < DOOR_REACH) {
      world.level.openDoor(door.id);
      bus.emit({ type: 'doorOpened', id: door.id });
      world.storyTrigger = true;
    }
  }

  dispose(): void {}
}
