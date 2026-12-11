/**
 * 2D geometry helpers. The game plays on the X/Z plane, so every "2D point" is
 * {x, z}. Boxes are axis-aligned.
 */

export interface Vec2 {
  x: number;
  z: number;
}

export interface Box {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Result of a segment/box intersection. */
export interface RayHit {
  /** Position along the segment in [0, 1]. */
  t: number;
  /** Surface normal at the hit; (0, 0) when the segment started inside the box. */
  nx: number;
  nz: number;
}

export const TAU = Math.PI * 2;

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const dist = (ax: number, az: number, bx: number, bz: number): number => Math.hypot(bx - ax, bz - az);
export const dist2 = (ax: number, az: number, bx: number, bz: number): number => (bx - ax) ** 2 + (bz - az) ** 2;

/** Smallest signed difference between two angles, in (-PI, PI]. */
export function angleDiff(a: number, b: number): number {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d <= -Math.PI) d += TAU;
  return d;
}

/** Exponential smoothing that does not depend on the frame rate. */
export const damp = (current: number, target: number, smoothing: number, dt: number): number =>
  lerp(current, target, 1 - Math.exp(-smoothing * dt));

export function makeBox(cx: number, cz: number, width: number, depth: number): Box {
  return { minX: cx - width / 2, maxX: cx + width / 2, minZ: cz - depth / 2, maxZ: cz + depth / 2 };
}

export const boxCenter = (b: Box): Vec2 => ({ x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2 });

export function pointInBox(x: number, z: number, box: Box, margin = 0): boolean {
  return x > box.minX - margin && x < box.maxX + margin && z > box.minZ - margin && z < box.maxZ + margin;
}

/** Distance from point p to the segment a-b. */
export function distPointToSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz;
  const t = len2 === 0 ? 0 : clamp(((px - ax) * dx + (pz - az) * dz) / len2, 0, 1);
  return dist(px, pz, ax + dx * t, az + dz * t);
}

/**
 * Pushes a circle (pos, radius) out of a box. Mutates `pos`.
 * Returns true if a collision was resolved.
 */
export function pushCircleOutOfBox(pos: Vec2, radius: number, box: Box): boolean {
  const cx = clamp(pos.x, box.minX, box.maxX);
  const cz = clamp(pos.z, box.minZ, box.maxZ);
  const dx = pos.x - cx;
  const dz = pos.z - cz;
  const d2 = dx * dx + dz * dz;
  if (d2 >= radius * radius) return false;

  if (d2 > 1e-10) {
    // Circle centre is outside the box: push along the closest-point direction.
    const d = Math.sqrt(d2);
    const push = radius - d;
    pos.x += (dx / d) * push;
    pos.z += (dz / d) * push;
  } else {
    // Circle centre is INSIDE the box: leave through the nearest side.
    const left = pos.x - box.minX;
    const right = box.maxX - pos.x;
    const top = pos.z - box.minZ;
    const bottom = box.maxZ - pos.z;
    const m = Math.min(left, right, top, bottom);
    if (m === left) pos.x = box.minX - radius;
    else if (m === right) pos.x = box.maxX + radius;
    else if (m === top) pos.z = box.minZ - radius;
    else pos.z = box.maxZ + radius;
  }
  return true;
}

/**
 * Segment (a -> b) versus an axis-aligned box, "slab method".
 * Returns null when there is no hit.
 */
export function segmentVsBox(ax: number, az: number, bx: number, bz: number, box: Box): RayHit | null {
  const dx = bx - ax;
  const dz = bz - az;
  let tMin = 0;
  let tMax = 1;
  let nx = 0;
  let nz = 0;

  // --- X slab ---
  if (Math.abs(dx) < 1e-9) {
    if (ax < box.minX || ax > box.maxX) return null;
  } else {
    let t1 = (box.minX - ax) / dx;
    let t2 = (box.maxX - ax) / dx;
    let n = -1; // entering through the min side => outward normal is -X
    if (t1 > t2) {
      [t1, t2] = [t2, t1];
      n = 1;
    }
    if (t1 > tMin) {
      tMin = t1;
      nx = n;
      nz = 0;
    }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }

  // --- Z slab ---
  if (Math.abs(dz) < 1e-9) {
    if (az < box.minZ || az > box.maxZ) return null;
  } else {
    let t1 = (box.minZ - az) / dz;
    let t2 = (box.maxZ - az) / dz;
    let n = -1;
    if (t1 > t2) {
      [t1, t2] = [t2, t1];
      n = 1;
    }
    if (t1 > tMin) {
      tMin = t1;
      nx = 0;
      nz = n;
    }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }

  return { t: tMin, nx, nz };
}

/** Closest hit of a segment against many boxes (or null). */
export function raycastBoxes(ax: number, az: number, bx: number, bz: number, boxes: readonly Box[]): RayHit | null {
  let best: RayHit | null = null;
  for (const box of boxes) {
    const hit = segmentVsBox(ax, az, bx, bz, box);
    if (hit && (!best || hit.t < best.t)) best = hit;
  }
  return best;
}

/** True if nothing blocks the straight line between two points. */
export function lineOfSight(ax: number, az: number, bx: number, bz: number, boxes: readonly Box[]): boolean {
  for (const box of boxes) {
    if (segmentVsBox(ax, az, bx, bz, box)) return false;
  }
  return true;
}
