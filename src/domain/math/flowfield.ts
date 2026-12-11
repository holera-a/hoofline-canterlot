/**
 * Flow field (a.k.a. "Dijkstra map") for enemy path finding.
 *
 * Algorithm: Breadth-First Search (BFS) starting from the target cell and
 * spreading over a grid. Every walkable cell receives its distance to the
 * target. An enemy standing in a cell simply steps to the neighbouring cell
 * with the smallest distance. One BFS serves ALL enemies, which is far cheaper
 * than running A* for each of them every frame.
 */
import type { Box, Vec2 } from './geometry';

export const UNREACHED = 32767;

const NEIGHBOURS: ReadonlyArray<readonly [number, number]> = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [1, -1], [-1, 1], [-1, -1],
];

export class FlowField {
  readonly cols: number;
  readonly rows: number;
  private readonly blocked: Uint8Array;
  private readonly dist: Int16Array;
  private readonly queue: Int32Array;

  /**
   * @param minX  world X of the grid's left edge
   * @param minZ  world Z of the grid's top edge
   * @param width world width of the grid
   * @param depth world depth of the grid
   * @param cell  cell size in world units
   */
  constructor(
    private readonly minX: number,
    private readonly minZ: number,
    width: number,
    depth: number,
    private readonly cell = 1,
  ) {
    this.cols = Math.ceil(width / cell);
    this.rows = Math.ceil(depth / cell);
    this.blocked = new Uint8Array(this.cols * this.rows);
    this.dist = new Int16Array(this.cols * this.rows).fill(UNREACHED);
    this.queue = new Int32Array(this.cols * this.rows);
  }

  private index(cx: number, cz: number): number {
    return cz * this.cols + cx;
  }

  private inside(cx: number, cz: number): boolean {
    return cx >= 0 && cz >= 0 && cx < this.cols && cz < this.rows;
  }

  cellX(x: number): number {
    return Math.floor((x - this.minX) / this.cell);
  }

  cellZ(z: number): number {
    return Math.floor((z - this.minZ) / this.cell);
  }

  /** World position of the centre of a cell. */
  cellCenter(cx: number, cz: number): Vec2 {
    return { x: this.minX + (cx + 0.5) * this.cell, z: this.minZ + (cz + 0.5) * this.cell };
  }

  isBlocked(cx: number, cz: number): boolean {
    return !this.inside(cx, cz) || this.blocked[this.index(cx, cz)] === 1;
  }

  /** Removes all blocked marks (used when a VIP door opens and the grid is rebuilt). */
  clearBlocked(): void {
    this.blocked.fill(0);
  }

  /** Marks every cell whose centre is closer than `margin` to a box as blocked. */
  blockBoxes(boxes: readonly Box[], margin = 0.6): void {
    for (let cz = 0; cz < this.rows; cz++) {
      for (let cx = 0; cx < this.cols; cx++) {
        const c = this.cellCenter(cx, cz);
        for (const b of boxes) {
          if (c.x > b.minX - margin && c.x < b.maxX + margin && c.z > b.minZ - margin && c.z < b.maxZ + margin) {
            this.blocked[this.index(cx, cz)] = 1;
            break;
          }
        }
      }
    }
  }

  /** Runs BFS from the world position (tx, tz). */
  compute(tx: number, tz: number): void {
    this.dist.fill(UNREACHED);
    let sx = this.cellX(tx);
    let sz = this.cellZ(tz);
    // If the target stands in a blocked/outside cell, start from the nearest free one.
    if (this.isBlocked(sx, sz)) {
      const found = this.nearestFree(sx, sz);
      if (!found) return;
      [sx, sz] = found;
    }

    let head = 0;
    let tail = 0;
    this.dist[this.index(sx, sz)] = 0;
    this.queue[tail++] = this.index(sx, sz);

    while (head < tail) {
      const current = this.queue[head++]!;
      const cx = current % this.cols;
      const cz = (current - cx) / this.cols;
      const d = this.dist[current]!;
      for (const [dx, dz] of NEIGHBOURS) {
        const nx = cx + dx;
        const nz = cz + dz;
        if (this.isBlocked(nx, nz)) continue;
        // No corner cutting: a diagonal step needs both orthogonal cells free.
        if (dx !== 0 && dz !== 0 && (this.isBlocked(cx + dx, cz) || this.isBlocked(cx, cz + dz))) continue;
        const ni = this.index(nx, nz);
        if (this.dist[ni] !== UNREACHED) continue;
        this.dist[ni] = d + 1;
        this.queue[tail++] = ni;
      }
    }
  }

  private nearestFree(cx: number, cz: number): [number, number] | null {
    for (let r = 1; r < 8; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (!this.isBlocked(cx + dx, cz + dz)) return [cx + dx, cz + dz];
        }
      }
    }
    return null;
  }

  /** Distance (in cells) from a world position to the target; UNREACHED if impossible. */
  distanceAt(x: number, z: number): number {
    const cx = this.cellX(x);
    const cz = this.cellZ(z);
    if (!this.inside(cx, cz)) return UNREACHED;
    return this.dist[this.index(cx, cz)]!;
  }

  /** Every walkable cell that can reach the last computed target. */
  reachableCells(): Vec2[] {
    const out: Vec2[] = [];
    for (let cz = 0; cz < this.rows; cz++) {
      for (let cx = 0; cx < this.cols; cx++) {
        if (this.dist[this.index(cx, cz)] !== UNREACHED) out.push(this.cellCenter(cx, cz));
      }
    }
    return out;
  }

  /**
   * Centre of the neighbouring cell an entity at (x, z) should step to in order
   * to approach the target, or null when there is no better neighbour.
   */
  nextCell(x: number, z: number): Vec2 | null {
    let cx = this.cellX(x);
    let cz = this.cellZ(z);
    if (!this.inside(cx, cz)) return null;
    let best = this.dist[this.index(cx, cz)]!;
    if (best === UNREACHED) {
      // Standing in a blocked cell (squeezed against a wall): look around.
      const found = this.nearestFree(cx, cz);
      if (!found) return null;
      [cx, cz] = found;
      best = this.dist[this.index(cx, cz)]!;
      if (best === UNREACHED) return null;
    }
    let bx = cx;
    let bz = cz;
    for (const [dx, dz] of NEIGHBOURS) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (this.isBlocked(nx, nz)) continue;
      if (dx !== 0 && dz !== 0 && (this.isBlocked(cx + dx, cz) || this.isBlocked(cx, cz + dz))) continue;
      const d = this.dist[this.index(nx, nz)]!;
      if (d < best) {
        best = d;
        bx = nx;
        bz = nz;
      }
    }
    if (bx === cx && bz === cz && this.dist[this.index(cx, cz)] === 0) return null;
    return this.cellCenter(bx, bz);
  }

  /** Unit direction towards the best neighbouring cell, or null. */
  directionAt(x: number, z: number): Vec2 | null {
    const c = this.nextCell(x, z);
    if (!c) return null;
    const dx = c.x - x;
    const dz = c.z - z;
    const len = Math.hypot(dx, dz) || 1;
    return { x: dx / len, z: dz / len };
  }
}
