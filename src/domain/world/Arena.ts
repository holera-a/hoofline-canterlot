import {
  type Box, type Vec2, lineOfSight, makeBox, pushCircleOutOfBox, raycastBoxes, type RayHit, dist,
} from '../math/geometry';
import { FlowField, UNREACHED } from '../math/flowfield';
import type { Rng } from '../math/rng';

export type PropKind = 'wall' | 'machine' | 'table' | 'pillar';

/** A solid object in the arena (also the data the renderer needs to build its mesh). */
export interface Prop {
  readonly box: Box;
  readonly kind: PropKind;
}

/** Half sizes of the playable area (the walls stand just outside). */
export const ARENA_HALF_X = 22;
export const ARENA_HALF_Z = 14;
const WALL = 2;

/**
 * One casino floor: static colliders plus the path-finding grid.
 * Create it with Arena.generate().
 */
export class Arena {
  readonly halfX = ARENA_HALF_X;
  readonly halfZ = ARENA_HALF_Z;
  readonly colliders: Box[];
  readonly flow: FlowField;
  private readonly spawnCells: Vec2[];

  private constructor(readonly props: Prop[]) {
    this.colliders = props.map((p) => p.box);
    const x0 = -ARENA_HALF_X - WALL;
    const z0 = -ARENA_HALF_Z - WALL;
    this.flow = new FlowField(x0, z0, (ARENA_HALF_X + WALL) * 2, (ARENA_HALF_Z + WALL) * 2, 1);
    this.flow.blockBoxes(this.colliders, 0.6);
    this.flow.compute(0, 0);
    this.spawnCells = this.flow.reachableCells().filter((c) => !this.flow.isBlocked(this.flow.cellX(c.x), this.flow.cellZ(c.z)));
  }

  /** True if all free cells can reach each other (no sealed-off pockets). */
  get isFullyConnected(): boolean {
    let free = 0;
    for (let cz = 0; cz < this.flow.rows; cz++) {
      for (let cx = 0; cx < this.flow.cols; cx++) {
        if (!this.flow.isBlocked(cx, cz)) free++;
      }
    }
    return free === this.spawnCells.length;
  }

  /**
   * Generates a floor. Obstacles are placed on the left half and mirrored to
   * the right, then the layout is validated with a BFS: if some area became
   * unreachable the attempt is rejected (rejection sampling).
   */
  static generate(floor: number, rng: Rng): Arena {
    const hx = ARENA_HALF_X;
    const hz = ARENA_HALF_Z;
    const walls: Prop[] = [
      { kind: 'wall', box: makeBox(0, -hz - WALL / 2, (hx + WALL) * 2, WALL) },
      { kind: 'wall', box: makeBox(0, hz + WALL / 2, (hx + WALL) * 2, WALL) },
      { kind: 'wall', box: makeBox(-hx - WALL / 2, 0, WALL, hz * 2) },
      { kind: 'wall', box: makeBox(hx + WALL / 2, 0, WALL, hz * 2) },
    ];

    for (let attempt = 0; attempt < 25; attempt++) {
      const props = [...walls, ...Arena.scatterObstacles(floor, rng)];
      const arena = new Arena(props);
      if (arena.isFullyConnected) return arena;
    }
    return new Arena(walls); // fallback: an empty hall is always valid
  }

  private static scatterObstacles(floor: number, rng: Rng): Prop[] {
    const wanted = 3 + Math.min(floor, 4);
    const placed: Box[] = [];
    const props: Prop[] = [];
    const kinds: PropKind[] = ['machine', 'machine', 'table', 'pillar'];

    for (let i = 0; i < wanted * 6 && placed.length < wanted; i++) {
      const kind = rng.pick(kinds);
      const w = kind === 'pillar' ? 1.8 : kind === 'table' ? 3.2 : rng.range(2.4, 5);
      const d = kind === 'pillar' ? 1.8 : kind === 'table' ? 3.2 : rng.range(1.6, 2.6);
      const cx = rng.range(-ARENA_HALF_X + 3 + w / 2, -3.2 - w / 2);
      const cz = rng.range(-ARENA_HALF_Z + 2 + d / 2, ARENA_HALF_Z - 2 - d / 2);
      const box = makeBox(cx, cz, w, d);
      if (Math.hypot(cx, cz) < 6) continue; // keep the middle open
      const crowded = placed.some(
        (o) => box.minX < o.maxX + 2.4 && box.maxX > o.minX - 2.4 && box.minZ < o.maxZ + 2.4 && box.maxZ > o.minZ - 2.4,
      );
      if (crowded) continue;
      placed.push(box);
      const mirror = makeBox(-cx, cz, w, d);
      props.push({ kind, box }, { kind, box: mirror });
    }
    return props;
  }

  // --------------------------------------------------------------- queries
  /** Pushes a circle out of every collider. Mutates `pos`. */
  resolveCircle(pos: Vec2, radius: number): boolean {
    let hit = false;
    for (const box of this.colliders) hit = pushCircleOutOfBox(pos, radius, box) || hit;
    return hit;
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

  /** True if the world position is inside a reachable cell. */
  isWalkable(x: number, z: number): boolean {
    return this.flow.distanceAt(x, z) !== UNREACHED;
  }
}
