/**
 * Procedural level generation.
 *
 * Clear levels are generated with BINARY SPACE PARTITIONING (BSP), a recursive
 * algorithm: start with one big rectangle (the building), repeatedly cut the
 * largest room in two with a wall, and punch a doorway through every wall.
 * Because every cut adds exactly one doorway between its two halves, the whole
 * building is connected BY CONSTRUCTION. Rooms are then grouped into "wings"
 * (subtrees of the BSP tree) separated by VIP doors that open when the
 * previous wing is cleared.
 */
import { ENEMIES, PATROL_CHANCE, REGULAR_ENEMIES, type EnemyId, type RegularEnemyId } from '../content/enemies';
import { THEMES, type FurnitureSet } from '../content/floors';
import type { LevelSpec } from '../content/levels';
import { type Box, type Vec2, dist, makeBox } from '../math/geometry';
import type { Rng } from '../math/rng';
import {
  type Door, type EnemyPlacement, Level, type LevelBlueprint, type Prop, type Room, type Wing, WALL_THICKNESS,
} from './Level';

const MIN_ROOM = 9;
const WALL = 1.2; // thickness of interior walls
const DOOR_WIDTH = 3.4;

interface Rect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

interface Split {
  axis: 'x' | 'z'; // 'x' = vertical wall at x = pos
  pos: number;
  gap: number; // centre of the doorway along the wall
  left: BspNode;
  right: BspNode;
  vip: boolean;
  doorBox: Box;
}

interface BspNode {
  rect: Rect;
  split: Split | null;
  leafRoom: number; // room id when this node is a leaf
}

const rectArea = (r: Rect): number => (r.x1 - r.x0) * (r.z1 - r.z0);
const rectToBox = (r: Rect): Box => ({ minX: r.x0, maxX: r.x1, minZ: r.z0, maxZ: r.z1 });

/** Public entry point: returns a ready-to-use Level for the spec. */
export function generateLevel(spec: LevelSpec, rng: Rng): Level {
  if (spec.kind === 'clear') return generateBuilding(spec, rng);
  if (spec.kind === 'home') return generateHome(spec);
  return generateHall(spec);
}

// =============================================================== halls
/** Single big room used by the activity levels and the boss. */
function generateHall(spec: LevelSpec): Level {
  const hw = spec.width / 2;
  const hh = spec.height / 2;
  const props: Prop[] = outerWalls(hw, hh);
  const pillar = (x: number, z: number): Prop => ({ kind: 'pillar', box: makeBox(x, z, 1.8, 1.8) });

  if (spec.kind === 'boss') {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) props.push(pillar(sx * 14, sz * 9));
  } else if (spec.kind === 'gallery') {
    for (const sx of [-1, 1]) {
      props.push({ kind: 'table', box: makeBox(sx * 18, -6, 3.2, 3.2) });
      props.push({ kind: 'table', box: makeBox(sx * 18, 6, 3.2, 3.2) });
      props.push(pillar(sx * 8, 0));
    }
  } else {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) props.push(pillar(sx * 17, sz * 17));
  }

  const room: Room = { id: 0, rect: makeBoxFromHalf(hw, hh), wing: 0, entrance: true };
  const spawn = { x: 0, z: hh - 4 };
  const blueprint: LevelBlueprint = {
    spec, width: spec.width, height: spec.height, rooms: [room], doors: [],
    wings: [{ id: 0, rooms: [0], depth: 0 }], props, spawn, elevator: { x: 0, z: hh - 4 }, placements: [],
  };
  return new Level(blueprint);
}

/**
 * Lucky's cottage: a living room on the left, a closed front door in the inner wall, and the
 * porch on the right where the mail pony waits.
 */
function generateHome(spec: LevelSpec): Level {
  const hw = spec.width / 2;
  const hh = spec.height / 2;
  const wallX = hw - 7; // the inner wall with the front door
  const door = 1.9; // half width of the doorway
  const props: Prop[] = [
    ...outerWalls(hw, hh),
    { kind: 'wall', box: { minX: wallX - 0.6, maxX: wallX + 0.6, minZ: -hh, maxZ: -door } },
    { kind: 'wall', box: { minX: wallX - 0.6, maxX: wallX + 0.6, minZ: door, maxZ: hh } },
    { kind: 'sofa', box: makeBox(-8, -hh + 1.4, 7, 2.2) },
    { kind: 'table', box: makeBox(-7, -2, 3.2, 3.2) },
    { kind: 'planter', box: makeBox(-hw + 1.6, hh - 1.6, 1.6, 1.6) },
    { kind: 'planter', box: makeBox(wallX - 2, -hh + 1.6, 1.4, 1.4) },
    { kind: 'machine', box: makeBox(-hw + 1.4, -2, 1.6, 4) },
    { kind: 'table', box: makeBox(2, hh - 1.5, 7, 1.8) },
    { kind: 'planter', box: makeBox(hw - 1.6, -hh + 1.6, 1.4, 1.4) },
  ];
  const rooms: Room[] = [
    { id: 0, rect: { minX: -hw, maxX: wallX - 0.6, minZ: -hh, maxZ: hh }, wing: 0, entrance: true },
    { id: 1, rect: { minX: wallX + 0.6, maxX: hw, minZ: -hh, maxZ: hh }, wing: 0, entrance: false },
  ];
  const doors: Door[] = [{
    id: 0, box: { minX: wallX - 0.6, maxX: wallX + 0.6, minZ: -door, maxZ: door }, wallAlongZ: true, rooms: [0, 1], vip: true,
    unlockWing: null, leadsToWing: null, open: false, slam: 0, slamDir: 1,
  }];
  const blueprint: LevelBlueprint = {
    spec, width: spec.width, height: spec.height, rooms, doors, wings: [{ id: 0, rooms: [0, 1], depth: 0 }], props,
    spawn: { x: -4, z: 4 }, elevator: { x: 0, z: 1000 }, placements: [],
  };
  return new Level(blueprint);
}

const makeBoxFromHalf = (hw: number, hh: number): Box => ({ minX: -hw, maxX: hw, minZ: -hh, maxZ: hh });

function outerWalls(hw: number, hh: number): Prop[] {
  const t = WALL_THICKNESS;
  return [
    { kind: 'wall', box: makeBox(0, -hh - t / 2, (hw + t) * 2, t) },
    { kind: 'wall', box: makeBox(0, hh + t / 2, (hw + t) * 2, t) },
    { kind: 'wall', box: makeBox(-hw - t / 2, 0, t, hh * 2) },
    { kind: 'wall', box: makeBox(hw + t / 2, 0, t, hh * 2) },
  ];
}

// ============================================================ buildings
function generateBuilding(spec: LevelSpec, rng: Rng): Level {
  for (let attempt = 0; attempt < 30; attempt++) {
    const level = tryBuilding(spec, rng, attempt < 20);
    const c = new Level(level.blueprint, true).connectivity();
    if (c.free === c.reached) return new Level(level.blueprint);
  }
  // Extremely unlikely: fall back to a furniture-free building (always connected).
  return new Level(tryBuilding(spec, rng, false).blueprint);
}

function tryBuilding(spec: LevelSpec, rng: Rng, withFurniture: boolean): { blueprint: LevelBlueprint } {
  const hw = spec.width / 2;
  const hh = spec.height / 2;
  const root: BspNode = { rect: { x0: -hw, z0: -hh, x1: hw, z1: hh }, split: null, leafRoom: -1 };

  // ---- 1. recursive-style splitting: always cut the (almost) largest leaf ----
  const leaves: BspNode[] = [root];
  while (leaves.length < spec.rooms) {
    const splittable = leaves
      .filter((n) => canSplit(n.rect))
      .sort((a, b) => rectArea(b.rect) - rectArea(a.rect));
    if (splittable.length === 0) break;
    const node = rng.pick(splittable.slice(0, 2));
    splitNode(node, rng);
    leaves.splice(leaves.indexOf(node), 1, node.split!.left, node.split!.right);
  }

  // ---- 2. rooms (in tree order) ----
  const rooms: Array<{ id: number; rect: Rect; wing: number }> = [];
  const collectLeaves = (n: BspNode, out: BspNode[]): BspNode[] => {
    if (n.split) {
      collectLeaves(n.split.left, out);
      collectLeaves(n.split.right, out);
    } else out.push(n);
    return out;
  };
  const ordered = collectLeaves(root, []);
  ordered.forEach((n, i) => {
    n.leafRoom = i;
    rooms.push({ id: i, rect: n.rect, wing: 0 });
  });

  // ---- 3. wings: cut the tree into `spec.wings` subtrees ----
  const wingRoots: BspNode[] = [root];
  const countLeaves = (n: BspNode): number => collectLeaves(n, []).length;
  while (wingRoots.length < spec.wings) {
    const candidates = wingRoots.filter((n) => n.split).sort((a, b) => countLeaves(b) - countLeaves(a));
    const pick = candidates[0];
    if (!pick) break;
    pick.split!.vip = true;
    wingRoots.splice(wingRoots.indexOf(pick), 1, pick.split!.left, pick.split!.right);
  }
  wingRoots.forEach((n, wingId) => {
    for (const leaf of collectLeaves(n, [])) rooms[leaf.leafRoom]!.wing = wingId;
  });

  // ---- 4. doors (every internal node is one doorway) ----
  const internals: BspNode[] = [];
  const walk = (n: BspNode): void => {
    if (n.split) {
      internals.push(n);
      walk(n.split.left);
      walk(n.split.right);
    }
  };
  walk(root);

  const roomAtPoint = (x: number, z: number): number => {
    const inside = rooms.find((rm) => x >= rm.rect.x0 && x <= rm.rect.x1 && z >= rm.rect.z0 && z <= rm.rect.z1);
    if (inside) return inside.id;
    // The probe point can land in the wall thickness next to a room; use the closest room (never "room 0").
    let best = rooms[0]!;
    let bestD = Infinity;
    for (const rm of rooms) {
      const dx = Math.max(rm.rect.x0 - x, 0, x - rm.rect.x1);
      const dz = Math.max(rm.rect.z0 - z, 0, z - rm.rect.z1);
      const d = dx * dx + dz * dz;
      if (d < bestD) { bestD = d; best = rm; }
    }
    return best.id;
  };
  interface RawDoor { node: BspNode; a: number; b: number }
  const rawDoors: RawDoor[] = internals.map((node) => {
    const s = node.split!;
    const off = WALL / 2 + 0.6;
    const [a, b] =
      s.axis === 'x'
        ? [roomAtPoint(s.pos - off, s.gap), roomAtPoint(s.pos + off, s.gap)]
        : [roomAtPoint(s.gap, s.pos - off), roomAtPoint(s.gap, s.pos + off)];
    return { node, a, b };
  });

  // ---- 5. wing graph: pick the start wing and the unlock order (BFS) ----
  const wingCount = wingRoots.length;
  const edges = rawDoors.filter((d) => d.node.split!.vip).map((d) => [rooms[d.a]!.wing, rooms[d.b]!.wing] as const);
  const degree = new Array<number>(wingCount).fill(0);
  for (const [a, b] of edges) {
    degree[a]!++;
    degree[b]!++;
  }
  const roomsPerWing = (w: number): number => rooms.filter((r) => r.wing === w).length;
  const startCandidates = [...Array(wingCount).keys()].filter((w) => degree[w] === 1 || wingCount === 1);
  const startWing = (startCandidates.length ? startCandidates : [0]).sort((a, b) => roomsPerWing(a) - roomsPerWing(b))[0]!;
  const depth = new Array<number>(wingCount).fill(-1);
  depth[startWing] = 0;
  const queue = [startWing];
  while (queue.length) {
    const w = queue.shift()!;
    for (const [a, b] of edges) {
      const other = a === w ? b : b === w ? a : -1;
      if (other >= 0 && depth[other] === -1) {
        depth[other] = depth[w]! + 1;
        queue.push(other);
      }
    }
  }

  // ---- 6. entrance room: the biggest room of the start wing ----
  const entranceRoom = rooms
    .filter((r) => r.wing === startWing)
    .sort((a, b) => rectArea(b.rect) - rectArea(a.rect))[0]!;

  const roomList: Room[] = rooms.map((r) => ({
    id: r.id, rect: rectToBox(r.rect), wing: r.wing, entrance: r.id === entranceRoom.id,
  }));

  const doors: Door[] = rawDoors.map((d, id) => {
    const s = d.node.split!;
    const wa = rooms[d.a]!.wing;
    const wb = rooms[d.b]!.wing;
    const near = (depth[wa] ?? 0) <= (depth[wb] ?? 0) ? wa : wb;
    const far = near === wa ? wb : wa;
    return {
      id, box: s.doorBox, wallAlongZ: s.axis === 'x', rooms: [d.a, d.b] as const, vip: s.vip,
      unlockWing: s.vip ? near : null, leadsToWing: s.vip ? far : null, open: !s.vip, slam: 0, slamDir: 1,
    };
  });

  const wings: Wing[] = [...Array(wingCount).keys()].map((id) => ({
    id, rooms: rooms.filter((r) => r.wing === id).map((r) => r.id), depth: Math.max(0, depth[id] ?? 0),
  }));

  // ---- 7. walls, VIP door slabs and furniture ----
  const props: Prop[] = outerWalls(hw, hh);
  for (const node of internals) props.push(...wallPieces(node.split!, node.rect));

  const center = (r: Rect): Vec2 => ({ x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 });
  const entranceCenter = center(entranceRoom.rect);
  const doorCenters = doors.map((d) => ({ x: (d.box.minX + d.box.maxX) / 2, z: (d.box.minZ + d.box.maxZ) / 2 }));

  if (withFurniture) {
    for (const room of rooms) props.push(...furnishRoom(room.rect, room.id === entranceRoom.id, doorCenters, rng, THEMES[spec.theme].furniture));
  }

  // ---- 8. enemies ----
  const placements = placeEnemies(spec, roomList, wings, props, doorCenters, entranceRoom.id, rng);

  const blueprint: LevelBlueprint = {
    spec, width: spec.width, height: spec.height, rooms: roomList, doors, wings, props,
    spawn: { x: entranceCenter.x, z: entranceCenter.z + 3 }, elevator: entranceCenter, placements,
  };
  return { blueprint };
}

function canSplit(r: Rect): boolean {
  return r.x1 - r.x0 >= MIN_ROOM * 2 + WALL || r.z1 - r.z0 >= MIN_ROOM * 2 + WALL;
}

/** Cuts a node in two (the recursive heart of BSP) and records the doorway position. */
function splitNode(node: BspNode, rng: Rng): void {
  const r = node.rect;
  const w = r.x1 - r.x0;
  const h = r.z1 - r.z0;
  const canX = w >= MIN_ROOM * 2 + WALL;
  const canZ = h >= MIN_ROOM * 2 + WALL;
  const axis: 'x' | 'z' = canX && canZ ? (w > h * 1.25 ? 'x' : h > w * 1.25 ? 'z' : rng.pick(['x', 'z'] as const)) : canX ? 'x' : 'z';

  if (axis === 'x') {
    const pos = rng.range(r.x0 + MIN_ROOM + WALL / 2, r.x1 - MIN_ROOM - WALL / 2);
    const gap = rng.range(r.z0 + 2 + DOOR_WIDTH / 2, r.z1 - 2 - DOOR_WIDTH / 2);
    node.split = {
      axis, pos, gap, vip: false,
      left: { rect: { x0: r.x0, z0: r.z0, x1: pos - WALL / 2, z1: r.z1 }, split: null, leafRoom: -1 },
      right: { rect: { x0: pos + WALL / 2, z0: r.z0, x1: r.x1, z1: r.z1 }, split: null, leafRoom: -1 },
      doorBox: { minX: pos - WALL / 2, maxX: pos + WALL / 2, minZ: gap - DOOR_WIDTH / 2, maxZ: gap + DOOR_WIDTH / 2 },
    };
  } else {
    const pos = rng.range(r.z0 + MIN_ROOM + WALL / 2, r.z1 - MIN_ROOM - WALL / 2);
    const gap = rng.range(r.x0 + 2 + DOOR_WIDTH / 2, r.x1 - 2 - DOOR_WIDTH / 2);
    node.split = {
      axis, pos, gap, vip: false,
      left: { rect: { x0: r.x0, z0: r.z0, x1: r.x1, z1: pos - WALL / 2 }, split: null, leafRoom: -1 },
      right: { rect: { x0: r.x0, z0: pos + WALL / 2, x1: r.x1, z1: r.z1 }, split: null, leafRoom: -1 },
      doorBox: { minX: gap - DOOR_WIDTH / 2, maxX: gap + DOOR_WIDTH / 2, minZ: pos - WALL / 2, maxZ: pos + WALL / 2 },
    };
  }
}

/** The two wall segments on both sides of the doorway. */
function wallPieces(s: Split, rect: Rect): Prop[] {
  const pieces: Box[] = [];
  const d = s.doorBox;
  if (s.axis === 'x') {
    pieces.push({ minX: d.minX, maxX: d.maxX, minZ: rect.z0, maxZ: d.minZ });
    pieces.push({ minX: d.minX, maxX: d.maxX, minZ: d.maxZ, maxZ: rect.z1 });
  } else {
    pieces.push({ minX: rect.x0, maxX: d.minX, minZ: d.minZ, maxZ: d.maxZ });
    pieces.push({ minX: d.maxX, maxX: rect.x1, minZ: d.minZ, maxZ: d.maxZ });
  }
  return pieces.map((box) => ({ kind: 'wall' as const, box }));
}

/** Slot cabinets along walls, tables and pillars in the open. Keeps doorways clear. */
function furnishRoom(rect: Rect, entrance: boolean, doorCenters: Vec2[], rng: Rng, set: FurnitureSet): Prop[] {
  const out: Prop[] = [];
  const area = rectArea(rect);
  const wanted = Math.max(1, Math.min(7, Math.round(area / 85))) - (entrance ? 1 : 0);
  const cx = (rect.x0 + rect.x1) / 2;
  const cz = (rect.z0 + rect.z1) / 2;

  for (let i = 0; i < wanted * 8 && out.length < wanted; i++) {
    const roll = rng.next();
    let box: Box;
    let kind: Prop['kind'];
    if (roll < 0.5) {
      // slot machine cabinet snapped to a wall
      kind = set.wall;
      const long = rng.range(2.6, 4.4);
      const deep = 1.5;
      const side = rng.int(0, 3);
      if (side < 2) {
        const x = rng.range(rect.x0 + 2.5 + long / 2, rect.x1 - 2.5 - long / 2);
        const z = side === 0 ? rect.z0 + 0.4 + deep / 2 : rect.z1 - 0.4 - deep / 2;
        box = makeBox(x, z, long, deep);
      } else {
        const z = rng.range(rect.z0 + 2.5 + long / 2, rect.z1 - 2.5 - long / 2);
        const x = side === 2 ? rect.x0 + 0.4 + deep / 2 : rect.x1 - 0.4 - deep / 2;
        box = makeBox(x, z, deep, long);
      }
    } else if (roll < 0.8) {
      kind = set.open;
      box = makeBox(rng.range(rect.x0 + 3.5, rect.x1 - 3.5), rng.range(rect.z0 + 3.5, rect.z1 - 3.5), 3.2, 3.2);
    } else {
      kind = set.post;
      box = makeBox(rng.range(rect.x0 + 3, rect.x1 - 3), rng.range(rect.z0 + 3, rect.z1 - 3), 1.8, 1.8);
    }
    const bc = { x: (box.minX + box.maxX) / 2, z: (box.minZ + box.maxZ) / 2 };
    if (doorCenters.some((d) => dist(d.x, d.z, bc.x, bc.z) < 5)) continue;
    // keep the elevator and the player's spawn point (3 units below it) free
    if (entrance && (dist(cx, cz, bc.x, bc.z) < 5 || dist(cx, cz + 3, bc.x, bc.z) < 4.5)) continue;
    if (out.some((o) => overlaps(o.box, box, 1.6))) continue;
    out.push({ kind, box });
  }
  return out;
}

function overlaps(a: Box, b: Box, margin: number): boolean {
  return a.minX < b.maxX + margin && a.maxX > b.minX - margin && a.minZ < b.maxZ + margin && a.maxZ > b.minZ - margin;
}

// ============================================================== enemies
function placeEnemies(
  spec: LevelSpec,
  rooms: readonly Room[],
  wings: readonly Wing[],
  props: readonly Prop[],
  doorCenters: readonly Vec2[],
  entranceId: number,
  rng: Rng,
): EnemyPlacement[] {
  // Rooms further from the start (deeper wings) and bigger rooms get more enemies.
  const weightOf = (r: Room): number => {
    if (r.id === entranceId) return 0;
    const wing = wings[r.wing]!;
    const area = (r.rect.maxX - r.rect.minX) * (r.rect.maxZ - r.rect.minZ);
    return area * (1 + 0.25 * wing.depth);
  };
  const totalWeight = rooms.reduce((sum, r) => sum + weightOf(r), 0) || 1;
  const placements: EnemyPlacement[] = [];
  const kinds = REGULAR_ENEMIES;

  for (const room of rooms) {
    let budget = Math.round((spec.budget * weightOf(room)) / totalWeight);
    const taken: Vec2[] = [];
    while (budget > 0) {
      const affordable = kinds.filter((k) => ENEMIES[k].cost <= budget && spec.mix[k] > 0);
      const id: EnemyId = affordable.length ? rng.weighted(affordable, (k) => spec.mix[k]) : 'drone';
      budget -= ENEMIES[id].cost;

      const spot = findFreeSpot(room.rect, props, doorCenters, taken, rng);
      if (!spot) continue;
      taken.push(spot);
      const patrol: Vec2[] = [];
      const patrolChance = id in PATROL_CHANCE ? PATROL_CHANCE[id as RegularEnemyId] : 0;
      if (rng.chance(patrolChance)) {
        for (let i = 0; i < 3; i++) {
          const p = findFreeSpot(room.rect, props, doorCenters, [], rng);
          if (p) patrol.push(p);
        }
      }
      placements.push({ enemy: id, x: spot.x, z: spot.z, patrol, room: room.id });
    }
  }
  return placements;
}

function findFreeSpot(
  rect: Box,
  props: readonly Prop[],
  doorCenters: readonly Vec2[],
  taken: readonly Vec2[],
  rng: Rng,
): Vec2 | null {
  for (let i = 0; i < 40; i++) {
    const x = rng.range(rect.minX + 2, rect.maxX - 2);
    const z = rng.range(rect.minZ + 2, rect.maxZ - 2);
    if (props.some((p) => x > p.box.minX - 1.4 && x < p.box.maxX + 1.4 && z > p.box.minZ - 1.4 && z < p.box.maxZ + 1.4)) continue;
    if (doorCenters.some((d) => dist(d.x, d.z, x, z) < 3.5)) continue;
    if (taken.some((t) => dist(t.x, t.z, x, z) < 2.2)) continue;
    return { x, z };
  }
  return null;
}
