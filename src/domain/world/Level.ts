import type { EnemyId } from '../content/enemies';
import type { LevelSpec } from '../content/levels';
import { FlowField, UNREACHED } from '../math/flowfield';
import {
  type Box, type RayHit, type Vec2, dist, lineOfSight, pointInBox, pushCircleOutOfBox, raycastBoxes,
} from '../math/geometry';
import type { Rng } from '../math/rng';

export type PropKind = 'wall' | 'machine' | 'table' | 'pillar' | 'sofa' | 'planter' | 'cage' | 'hay' | 'tree';

/** A solid object (also the data the renderer needs to build its mesh). */
export interface Prop {
  readonly box: Box;
  readonly kind: PropKind;
}

export interface Room {
  readonly id: number;
  readonly rect: Box;
  readonly wing: number;
  readonly entrance: boolean;
}

/** A passage between two rooms. VIP doors are solid until their wing is cleared. */
export interface Door {
  readonly id: number;
  /** The opening in the wall. */
  readonly box: Box;
  /** True when the wall runs along the Z axis. */
  readonly wallAlongZ: boolean;
  readonly rooms: readonly [number, number];
  readonly vip: boolean;
  /** Wing that has to be cleared before this VIP door opens (null for ordinary doorways). */
  readonly unlockWing: number | null;
  /** The wing this door leads to. */
  readonly leadsToWing: number | null;
  open: boolean;
  /** Seconds left of the swing animation after the door was kicked (also read by the renderer). */
  slam: number;
  /** +1 / -1: which way the door was thrown (away from whoever kicked it). */
  slamDir: number;
}

export interface Wing {
  readonly id: number;
  readonly rooms: readonly number[];
  /** Number of VIP doors between the start wing and this wing. */
  readonly depth: number;
}

export interface EnemyPlacement {
  readonly enemy: EnemyId;
  readonly x: number;
  readonly z: number;
  readonly patrol: readonly Vec2[];
  readonly room: number;
}

/** Everything the generator produces; a Level turns it into a playable, queryable object. */
export interface LevelBlueprint {
  readonly spec: LevelSpec;
  readonly width: number;
  readonly height: number;
  readonly rooms: readonly Room[];
  readonly doors: Door[];
  readonly wings: readonly Wing[];
  readonly props: readonly Prop[];
  readonly spawn: Vec2;
  readonly elevator: Vec2;
  readonly placements: readonly EnemyPlacement[];
}

export const WALL_THICKNESS = 2;

/**
 * One playable level: static colliders, doors and the path-finding grid.
 * Create blueprints with generateLevel() (LevelGenerator.ts).
 */
export class Level {
  readonly spec: LevelSpec;
  readonly width: number;
  readonly height: number;
  readonly rooms: readonly Room[];
  readonly doors: Door[];
  readonly wings: readonly Wing[];
  readonly props: readonly Prop[];
  readonly spawn: Vec2;
  readonly elevator: Vec2;
  readonly placements: readonly EnemyPlacement[];
  readonly flow: FlowField;
  colliders: Box[] = [];
  /** Bumped every time movable cover is rearranged, so views know to animate it. */
  coverVersion = 0;
  private spawnCells: Vec2[] = [];

  constructor(blueprint: LevelBlueprint, openAllDoors = false) {
    this.spec = blueprint.spec;
    this.width = blueprint.width;
    this.height = blueprint.height;
    this.rooms = blueprint.rooms;
    // Doors are copied: the same blueprint can back several Levels (e.g. a connectivity check).
    this.doors = blueprint.doors.map((d) => ({ ...d, open: openAllDoors ? true : d.open }));
    this.wings = blueprint.wings;
    this.props = blueprint.props;
    this.spawn = blueprint.spawn;
    this.elevator = blueprint.elevator;
    this.placements = blueprint.placements;

    const w = this.width + WALL_THICKNESS * 2;
    const h = this.height + WALL_THICKNESS * 2;
    this.flow = new FlowField(-w / 2, -h / 2, w, h, 1);
    this.rebuildNavigation();
  }

  /** Rebuilds colliders and the BFS grid (after a VIP door opened). */
  rebuildNavigation(): void {
    this.colliders = [
      ...this.props.map((p) => p.box),
      ...this.doors.filter((d) => !d.open).map((d) => d.box),
    ];
    this.flow.clearBlocked();
    this.flow.blockBoxes(this.colliders, 0.6);
    this.flow.compute(this.spawn.x, this.spawn.z);
    this.spawnCells = this.flow.reachableCells();
  }

  /** A separate path-finding grid (e.g. for the autopilot bot) that shares this level's walls. */
  createNavigator(): FlowField {
    const w = this.width + WALL_THICKNESS * 2;
    const h = this.height + WALL_THICKNESS * 2;
    const nav = new FlowField(-w / 2, -h / 2, w, h, 1);
    nav.blockBoxes(this.colliders, 0.6);
    return nav;
  }

  /**
   * Boss "chaos shift": every pillar jumps to a new random spot. The boxes are mutated in
   * place (colliders share them), so collision and path-finding follow immediately.
   * Spots keep away from `avoid` (player, boss), from the elevator and from each other.
   */
  rearrangeCover(rng: Rng, avoid: readonly Vec2[]): Vec2[] {
    const hw = this.width / 2 - 5;
    const hh = this.height / 2 - 5;
    const placed: Vec2[] = [];
    for (const prop of this.props) {
      if (prop.kind !== 'pillar') continue;
      const half = (prop.box.maxX - prop.box.minX) / 2;
      let best: Vec2 = { x: (prop.box.minX + prop.box.maxX) / 2, z: (prop.box.minZ + prop.box.maxZ) / 2 };
      for (let attempt = 0; attempt < 40; attempt++) {
        const x = rng.range(-hw, hw);
        const z = rng.range(-hh, hh);
        const free =
          placed.every((q) => dist(x, z, q.x, q.z) >= 7) &&
          avoid.every((q) => dist(x, z, q.x, q.z) >= 4.5) &&
          dist(x, z, this.elevator.x, this.elevator.z) >= 5;
        if (free) {
          best = { x, z };
          break;
        }
      }
      prop.box.minX = best.x - half;
      prop.box.maxX = best.x + half;
      prop.box.minZ = best.z - half;
      prop.box.maxZ = best.z + half;
      placed.push(best);
    }
    this.coverVersion += 1;
    this.rebuildNavigation();
    return placed;
  }

  /** Opens a VIP door. Returns true if its state changed. */
  openDoor(id: number): boolean {
    const door = this.doors.find((d) => d.id === id);
    if (!door || door.open) return false;
    door.open = true;
    this.rebuildNavigation();
    return true;
  }

  /** Number of walkable cells and how many of them the BFS can reach from the spawn. */
  connectivity(): { free: number; reached: number } {
    let free = 0;
    for (let cz = 0; cz < this.flow.rows; cz++) {
      for (let cx = 0; cx < this.flow.cols; cx++) if (!this.flow.isBlocked(cx, cz)) free++;
    }
    return { free, reached: this.spawnCells.length };
  }

  roomAt(x: number, z: number): Room | null {
    return this.rooms.find((r) => pointInBox(x, z, r.rect)) ?? null;
  }

  // --------------------------------------------------------------- queries
  /** Pushes a circle out of every collider. Mutates `pos`. */
  resolveCircle(pos: Vec2, radius: number): boolean {
    let hit = false;
    for (const box of this.colliders) hit = pushCircleOutOfBox(pos, radius, box) || hit;
    return hit;
  }

  /**
   * Like resolveCircle, but for a body that has just MOVED from `prev`. Where two solids leave a
   * gap narrower than the body (a cabinet standing 0.4 from a wall), pushing out of one box shoves
   * the body into the other, and it ends up with its centre inside a wall. In that case the move
   * is cancelled instead. Returns true when the body touched something.
   */
  settleCircle(pos: Vec2, prev: Vec2, radius: number): boolean {
    const hit = this.resolveCircle(pos, radius);
    if (hit && this.pointInSolid(pos.x, pos.z) && !this.pointInSolid(prev.x, prev.z)) {
      pos.x = prev.x;
      pos.z = prev.z;
    }
    return hit;
  }

  /** True when the point lies inside a wall, a prop or a closed door. */
  pointInSolid(x: number, z: number): boolean {
    for (const box of this.colliders) if (pointInBox(x, z, box)) return true;
    return false;
  }

  /** True when a circle fits at (x, z): inside the building and clear of every solid. */
  isOpenSpot(x: number, z: number, radius: number): boolean {
    if (Math.abs(x) > this.width / 2 - radius || Math.abs(z) > this.height / 2 - radius) return false;
    for (const b of this.colliders) {
      if (x > b.minX - radius && x < b.maxX + radius && z > b.minZ - radius && z < b.maxZ + radius) return false;
    }
    return true;
  }

  /**
   * The open spot (see isOpenSpot) closest to (x, z), found by searching rings of growing radius.
   * Teleporting bosses use it so that they never land inside a wall or outside the building.
   * With `from`, the spot must also be in plain view of that point (same room, not behind a wall).
   * Falls back to the point itself pushed out of the walls when nothing suitable is found.
   */
  nearestOpenSpot(x: number, z: number, radius: number, from?: Vec2): Vec2 {
    const fits = (px: number, pz: number): boolean =>
      this.isOpenSpot(px, pz, radius) && (!from || this.hasLineOfSight(from.x, from.z, px, pz));
    if (fits(x, z)) return { x, z };
    for (let r = 0.5; r <= 12; r += 0.5) {
      const steps = Math.max(8, Math.round(r * 6));
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const px = x + Math.cos(a) * r;
        const pz = z + Math.sin(a) * r;
        if (fits(px, pz)) return { x: px, z: pz };
      }
    }
    const fallback = { x, z };
    this.resolveCircle(fallback, radius);
    return fallback;
  }

  hasLineOfSight(ax: number, az: number, bx: number, bz: number): boolean {
    return lineOfSight(ax, az, bx, bz, this.colliders);
  }

  raycast(ax: number, az: number, bx: number, bz: number): RayHit | null {
    return raycastBoxes(ax, az, bx, bz, this.colliders);
  }

  /** Recomputes the BFS distance field towards `target`. Call a few times per second. */
  updateFlow(target: Vec2): void {
    this.flow.compute(target.x, target.z);
  }

  /** Random walkable cell at least `minDist` away from `avoid`. */
  pickSpawn(rng: Rng, avoid: Vec2, minDist: number): Vec2 {
    for (let i = 0; i < 40; i++) {
      const c = rng.pick(this.spawnCells);
      if (dist(c.x, c.z, avoid.x, avoid.z) >= minDist) return { x: c.x, z: c.z };
    }
    return { ...rng.pick(this.spawnCells) };
  }

  isWalkable(x: number, z: number): boolean {
    return this.flow.distanceAt(x, z) !== UNREACHED;
  }
}
