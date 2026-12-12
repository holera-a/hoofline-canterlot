/**
 * What lies around Lucky's cottage before each floor. The mess only ever grows: every home keeps
 * everything from the previous one and adds more (empty bottles, pizza boxes, shell casings, blood...),
 * so the player watches her sink deeper into the casino life. Positions are fixed data (and a tiny
 * hash of the item number for the scatter groups), so the room looks the same on every load.
 * The renderer (`infrastructure/three/HomeClutter.ts`) turns these items into 3D props.
 */

export type ClutterKind =
  | 'bottle' | 'bottleLying' | 'bottleBroken' | 'can' | 'canCrushed' | 'pizza' | 'takeaway' | 'ashtray' | 'paper' | 'receipt'
  | 'chip' | 'chipStack' | 'card' | 'casing' | 'towel' | 'boot' | 'chair' | 'dishes' | 'trashHeap' | 'web'
  | 'stainDrink' | 'stainBlood' | 'stainDirt' | 'scorch';

export interface ClutterItem {
  readonly kind: ClutterKind;
  /** The first home (1-based) in which the item is there; it stays in every later home. */
  readonly from: number;
  readonly x: number;
  readonly z: number;
  /** Height above the floor (on a table or the sofa). */
  readonly y: number;
  /** Rotation around the vertical axis, radians. */
  readonly rot: number;
  /** Size multiplier or a small variant number, depending on the kind. */
  readonly size: number;
}

/** A tiny deterministic hash (0..1) of two integers: the same room on every load. */
export function hash01(i: number, k: number): number {
  let x = Math.imul(i + 1, 374761393) ^ Math.imul(k + 7, 668265263);
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

interface Zone { readonly x0: number; readonly x1: number; readonly z0: number; readonly z1: number }

// Free floor areas of the living room (x -17..9.4, z -11..11), away from the sofa, tables and the door.
const AROUND_SOFA: Zone = { x0: -12, x1: -3, z0: -7.8, z1: -5.2 };
const AROUND_TABLE: Zone = { x0: -10.5, x1: -3.5, z0: -4.6, z1: 1 };
const WEST: Zone = { x0: -14, x1: -11, z0: -5.5, z1: 5 };
const MIDDLE: Zone = { x0: -2, x1: 8, z0: -5, z1: 5 };
const SOUTH: Zone = { x0: -13, x1: -3, z0: 4.5, z1: 9.5 };
const DOOR: Zone = { x0: 5.5, x1: 9, z0: -3.4, z1: 3.4 };
const NW_CORNER: Zone = { x0: -16.4, x1: -13.4, z0: -10.4, z1: -7.6 };

const items: ClutterItem[] = [];
let counter = 0;

/** Where the furniture stands (see `generateHome`): loose things on the floor must not lie inside it. */
export function insideFurniture(x: number, z: number): boolean {
  const circle = (cx: number, cz: number, r: number): boolean => (x - cx) ** 2 + (z - cz) ** 2 < r * r;
  return circle(-7, -2, 1.9) // round table
    || circle(2, 9.5, 3.9) // big round table at the south wall
    || circle(-15.4, 9.4, 1.3) || circle(8, -9.4, 1.3) // planters
    || (x > -11.7 && x < -4.3 && z < -8.3) // sofa
    || (x < -14.6 && z > -4.2 && z < 0.2); // slot machine
}

const LOOSE_ON_FLOOR = new Set<ClutterKind>(['bottle', 'bottleLying', 'bottleBroken', 'can', 'canCrushed', 'pizza', 'takeaway', 'paper', 'receipt', 'chip', 'chipStack', 'card', 'casing', 'towel', 'boot', 'chair', 'ashtray']);

function put(kind: ClutterKind, from: number, x: number, z: number, rot = 0, size = 1, y = 0): void {
  items.push({ kind, from, x, z, y, rot, size });
  counter++;
}

/** `count` pieces scattered over a zone; each piece enters at `from[i % from.length]`. */
function scatter(kind: ClutterKind, from: readonly number[], count: number, zone: Zone, seed: number): void {
  for (let i = 0; i < count; i++) {
    // the same seed always gives the same spot; if it lands inside furniture, the next salt is tried
    let x = 0;
    let z = 0;
    for (let salt = 0; salt < 12; salt++) {
      const n = seed * 101 + i + salt * 5003;
      x = zone.x0 + hash01(n, 1) * (zone.x1 - zone.x0);
      z = zone.z0 + hash01(n, 2) * (zone.z1 - zone.z0);
      if (!LOOSE_ON_FLOOR.has(kind) || !insideFurniture(x, z)) break;
    }
    const n = seed * 101 + i;
    put(kind, from[i % from.length]!, x, z, hash01(n, 3) * Math.PI * 2, 0.9 + hash01(n, 4) * 0.2);
  }
}

// ---- home 1: tidy-ish. A lazy week: a bottle, some cards on the table, a crumpled note.
put('card', 1, -7.4, -2.3, 0.4, 0, 1.08);
put('card', 1, -6.9, -2.6, -0.3, 1, 1.08);
put('card', 1, -7.1, -1.7, 1.2, 2, 1.08);
put('chipStack', 1, -6.2, -1.2, 0, 4, 1.08);
put('ashtray', 1, -8.2, -1.2, 0, 0, 1.1);
put('can', 1, -6.5, -2.9, 0.5, 1, 1.08);
put('bottleLying', 1, -4.6, -6.4, 0.7, 1);
put('paper', 1, -12.6, 3.2, 0.3, 1);
put('paper', 1, -2.8, -5.6, 1.1, 1);
put('chip', 1, -5.1, -1.4, 0, 0);
put('bottle', 1, -10.2, -3.6, 1.4, 1);
put('paper', 1, 3.6, 2.2, 2.1, 1);
put('card', 1, 1.2, -3.2, 0.9, 4);
put('chip', 1, 2.4, 3.1, 0, 1);

// ---- home 2: messy. Bottles by the sofa, a pizza box, an overflowing ashtray, the first stain.
put('stainDrink', 2, -6.3, -0.2, 0.4, 1.1);
put('pizza', 2, -9.2, -9.5, 0.12, 0, 0.7);
put('ashtray', 2, -3.4, -3.6, 0, 1);
scatter('bottle', [2], 3, AROUND_SOFA, 1);
scatter('bottleLying', [2], 2, AROUND_TABLE, 2);
scatter('can', [2], 3, MIDDLE, 3);
scatter('paper', [2], 4, SOUTH, 4);
scatter('receipt', [2], 3, AROUND_TABLE, 5);
scatter('chip', [2], 5, AROUND_TABLE, 6);
scatter('card', [2], 4, MIDDLE, 7);
put('takeaway', 2, -12.4, 0.6, 0.5, 0);
put('takeaway', 2, -4.8, 5.2, 2.1, 1);
put('web', 2, -16.3, -10.3, 0, 1);

// ---- home 3: still messy, but the pile grows: dishes, trash bags, the first shell casings.
put('dishes', 3, 1.2, 9.6, 0.5, 0, 1.1);
put('pizza', 3, -10.4, -4.1, 0.9, 1);
put('pizza', 3, 1.5, 4.6, -0.5, 0);
put('trashHeap', 3, -15, -9, 0.4, 0);
put('chair', 3, -3.2, -4.2, 0.8, 0);
put('stainDirt', 3, -9, 3.5, 0.8, 1.3);
put('stainDirt', 3, 3, -1.6, 2.2, 1.1);
put('web', 3, 9.1, -10.4, 1, 1);
scatter('bottle', [3], 4, SOUTH, 8);
scatter('bottleLying', [3], 3, MIDDLE, 9);
scatter('can', [3], 4, WEST, 10);
scatter('canCrushed', [3], 3, MIDDLE, 11);
scatter('takeaway', [3], 2, SOUTH, 12);
scatter('paper', [3], 6, MIDDLE, 13);
scatter('receipt', [3], 4, SOUTH, 14);
scatter('casing', [3], 6, DOOR, 15);
scatter('card', [3], 5, SOUTH, 16);
scatter('chip', [3], 4, SOUTH, 17);

// ---- home 4: filthy. Blood on towels and boots, a bigger trash heap, dead plants, a second wrecked chair.
put('trashHeap', 4, -15.2, -8.8, 1.1, 1);
put('trashHeap', 4, -1.5, 9.5, 0.2, 2);
put('stainBlood', 4, 7.3, 1.2, 0.3, 1.2);
put('stainBlood', 4, -1.2, -0.8, 1.9, 0.9);
put('stainBlood', 4, -9.2, 2.2, 2.7, 1);
put('towel', 4, 6.7, -2.4, 0.6, 0);
put('towel', 4, -5.4, 3.2, 2.3, 1);
put('boot', 4, 7.9, 2.8, 0.4, 0);
put('boot', 4, 7.1, 3.3, 2.6, 1);
put('chair', 4, -12.2, 6.8, 3.9, 1);
put('stainDirt', 4, -4.5, 6.8, 1.2, 1.4);
put('stainDrink', 4, -12.8, 2.2, 0.2, 1.2);
scatter('bottle', [4], 4, AROUND_SOFA, 18);
scatter('bottleLying', [4], 4, SOUTH, 19);
scatter('bottleBroken', [4], 3, DOOR, 20);
scatter('can', [4], 6, MIDDLE, 21);
scatter('canCrushed', [4], 4, AROUND_TABLE, 22);
scatter('pizza', [4], 2, WEST, 23);
scatter('takeaway', [4], 3, MIDDLE, 24);
scatter('paper', [4], 8, SOUTH, 25);
scatter('receipt', [4], 4, MIDDLE, 26);
scatter('casing', [4], 10, MIDDLE, 27);
scatter('card', [4], 6, AROUND_SOFA, 28);
scatter('chip', [4], 6, WEST, 29);

// ---- home 5 (and the epilogue): wrecked. Pools of blood, a burnt patch, casings everywhere, trash up to the sofa.
put('scorch', 5, -3.4, 1.8, 0.7, 1.4);
put('stainBlood', 5, 2.6, 0.6, 0.6, 1.6);
put('stainBlood', 5, -6, -6.4, 1.4, 1.2);
put('stainBlood', 5, 8.4, -2, 2.2, 1);
put('stainBlood', 5, -11.5, 7.8, 0.4, 1.1);
put('stainDirt', 5, -1, 3.6, 0.5, 1.6);
put('stainDrink', 5, 4.6, 6.4, 2.5, 1.3);
put('trashHeap', 5, -12.6, -9.4, 2.4, 2);
put('trashHeap', 5, -15.4, -5.4, 0.9, 1);
put('trashHeap', 5, -15.8, 6.4, 1.7, 1);
put('towel', 5, 1.2, -3, 0.9, 1);
put('towel', 5, -12, -2, 2.8, 0);
put('boot', 5, -4.4, 1.6, 1.3, 0);
put('boot', 5, 4.2, 5.4, 4, 1);
put('chair', 5, 4.6, 1.8, 2.5, 0);
put('dishes', 5, 4.2, 9.2, 1.8, 1, 1.1);
put('pizza', 5, -2.4, 7.4, 0.3, 1);
scatter('bottle', [5], 5, SOUTH, 30);
scatter('bottleLying', [5], 5, MIDDLE, 31);
scatter('bottleBroken', [5], 4, AROUND_TABLE, 32);
scatter('can', [5], 6, SOUTH, 33);
scatter('canCrushed', [5], 5, WEST, 34);
scatter('pizza', [5], 2, NW_CORNER, 35);
scatter('paper', [5], 10, AROUND_SOFA, 36);
scatter('receipt', [5], 5, DOOR, 37);
scatter('casing', [5], 16, { x0: -8, x1: 9, z0: -6, z1: 6 }, 38);
scatter('card', [5], 8, MIDDLE, 39);
scatter('chip', [5], 8, { x0: -12, x1: 4, z0: -3, z1: 8 }, 40);

/** Everything in the cottage before floor `homeIndex`: later homes contain all items of earlier ones. */
export function clutterFor(homeIndex: number): readonly ClutterItem[] {
  return items.filter((it) => it.from <= Math.max(1, Math.floor(homeIndex)));
}

/** Number of items the biggest mess has (for tests and docs). */
export const CLUTTER_TOTAL = counter;
export { LOOSE_ON_FLOOR };

/** Flies buzzing over the garbage (animated dots). */
export const flyCount = (homeIndex: number): number => (homeIndex < 3 ? 0 : homeIndex === 3 ? 4 : homeIndex === 4 ? 9 : 15);
/** Cockroaches scurrying along the walls. */
export const roachCount = (homeIndex: number): number => (homeIndex < 4 ? 0 : homeIndex === 4 ? 3 : 7);

/**
 * Brightness factor of the lamp at time `t` (seconds): steady in the first homes, then a failing
 * bulb that stutters, and in the last homes mostly dark with short flashes.
 */
export function lampFlicker(homeIndex: number, t: number): number {
  if (homeIndex < 4) return 1;
  const heavy = homeIndex >= 5;
  const period = heavy ? 2.6 : 5.5;
  const phase = t % period;
  const dip = heavy ? 0.5 : 0.7;
  if (phase > period - 0.5) return Math.sin(phase * 53) > 0 ? dip : 1;
  if (heavy && phase > period * 0.4 && phase < period * 0.4 + 0.2) return 0.35;
  return 1;
}
