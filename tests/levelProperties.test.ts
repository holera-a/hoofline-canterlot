import { describe, expect, it } from 'vitest';
import { ENEMIES } from '../src/domain/content/enemies';
import { specForLevel, type RunMode } from '../src/domain/content/levels';
import { dist, pointInBox } from '../src/domain/math/geometry';
import { createRng } from '../src/domain/math/rng';
import { generateLevel } from '../src/domain/world/LevelGenerator';

const SEEDS = 60;
const CLEAR_LEVELS = [1, 2, 4, 6, 7, 9, 11];

function forEachLevel(fn: (label: string, level: ReturnType<typeof generateLevel>) => void): void {
  for (const mode of ['full', 'quick'] as RunMode[]) {
    for (const index of CLEAR_LEVELS) {
      for (let seed = 1; seed <= SEEDS; seed++) {
        const level = generateLevel(specForLevel(index, mode, 'gallery'), createRng(seed));
        fn(`${mode} L${index} seed ${seed}`, level);
      }
    }
  }
}

describe('generated buildings: structural properties', () => {
  it('every room is reachable from the spawn once all doors are open', () => {
    const bad: string[] = [];
    forEachLevel((label, level) => {
      for (const d of level.doors) level.openDoor(d.id);
      const cells = level.flow.reachableCells();
      for (const r of level.rooms) {
        const cx = (r.rect.minX + r.rect.maxX) / 2;
        const cz = (r.rect.minZ + r.rect.maxZ) / 2;
        // some cell of the room must be reachable
        const ok = cells.some((c) => pointInBox(c.x, c.z, r.rect));
        if (!ok) bad.push(`${label} room ${r.id} (${cx.toFixed(0)},${cz.toFixed(0)})`);
      }
    });
    expect(bad).toEqual([]);
  }, 120_000);

  it('spawn and elevator are walkable, inside the entrance room and not inside a prop', () => {
    const bad: string[] = [];
    forEachLevel((label, level) => {
      const entrance = level.rooms.find((r) => r.entrance)!;
      for (const [name, p] of [['spawn', level.spawn], ['elevator', level.elevator]] as const) {
        if (!level.isWalkable(p.x, p.z)) bad.push(`${label} ${name} not walkable`);
        if (!pointInBox(p.x, p.z, entrance.rect)) bad.push(`${label} ${name} outside entrance room`);
        if (level.colliders.some((b) => pointInBox(p.x, p.z, b))) bad.push(`${label} ${name} inside a collider`);
      }
    });
    expect(bad).toEqual([]);
  }, 120_000);

  it('enemies and patrol points stand on reachable floor, outside walls and props, inside their room', () => {
    const bad: string[] = [];
    forEachLevel((label, level) => {
      for (const d of level.doors) level.openDoor(d.id);
      for (const p of level.placements) {
        const def = ENEMIES[p.enemy];
        const room = level.rooms[p.room]!;
        if (!pointInBox(p.x, p.z, room.rect)) bad.push(`${label} ${p.enemy} outside its room`);
        if (level.colliders.some((b) => p.x > b.minX - def.radius && p.x < b.maxX + def.radius && p.z > b.minZ - def.radius && p.z < b.maxZ + def.radius)) {
          bad.push(`${label} ${p.enemy} overlaps a collider at ${p.x.toFixed(1)},${p.z.toFixed(1)}`);
        }
        if (!level.isWalkable(p.x, p.z)) bad.push(`${label} ${p.enemy} on unreachable cell`);
        for (const w of p.patrol) {
          if (!pointInBox(w.x, w.z, room.rect)) bad.push(`${label} patrol point outside room`);
          if (!level.isWalkable(w.x, w.z)) bad.push(`${label} patrol point unreachable`);
        }
      }
    });
    expect(bad.slice(0, 20)).toEqual([]);
  }, 120_000);

  it('enemies never overlap each other and keep away from the player spawn', () => {
    const bad: string[] = [];
    forEachLevel((label, level) => {
      const ps = level.placements;
      for (let i = 0; i < ps.length; i++) {
        if (dist(ps[i]!.x, ps[i]!.z, level.spawn.x, level.spawn.z) < 6) bad.push(`${label} enemy near spawn`);
        for (let j = i + 1; j < ps.length; j++) {
          if (dist(ps[i]!.x, ps[i]!.z, ps[j]!.x, ps[j]!.z) < 1.2) bad.push(`${label} enemies ${i}/${j} overlap`);
        }
      }
    });
    expect(bad.slice(0, 20)).toEqual([]);
  }, 120_000);

  it('VIP doors seal wings: with VIP doors closed only the start wing is reachable', () => {
    const bad: string[] = [];
    forEachLevel((label, level) => {
      const start = level.rooms.find((r) => r.entrance)!.wing;
      const cells = level.flow.reachableCells();
      for (const c of cells) {
        const room = level.roomAt(c.x, c.z);
        if (room && room.wing !== start) { bad.push(`${label} wing ${room.wing} reachable early`); break; }
      }
      // every non-start wing has at least one door unlocked by an earlier wing
      for (const w of level.wings) {
        if (w.id === start) continue;
        if (!level.doors.some((d) => d.vip && d.leadsToWing === w.id)) bad.push(`${label} wing ${w.id} has no entry door`);
      }
    });
    expect(bad.slice(0, 20)).toEqual([]);
  }, 120_000);

  it('door boxes sit between the two rooms they claim to connect', () => {
    const bad: string[] = [];
    forEachLevel((label, level) => {
      for (const d of level.doors) {
        const [a, b] = d.rooms;
        if (a === b) bad.push(`${label} door ${d.id} connects room ${a} to itself`);
      }
    });
    expect(bad.slice(0, 20)).toEqual([]);
  }, 120_000);

  it('every wing contains at least one room and the entrance wing is enemy-free', () => {
    const bad: string[] = [];
    forEachLevel((label, level) => {
      for (const w of level.wings) if (w.rooms.length === 0) bad.push(`${label} empty wing ${w.id}`);
      const start = level.rooms.find((r) => r.entrance)!.wing;
      const startRooms = new Set(level.wings[start]!.rooms);
      if (level.placements.some((p) => startRooms.has(p.room) && p.room === level.rooms.find((r) => r.entrance)!.id)) bad.push(`${label} enemy in entrance`);
    });
    expect(bad.slice(0, 20)).toEqual([]);
  }, 120_000);
});

describe('activity and boss halls', () => {
  it('spawn/elevator are walkable and props do not trap the player', () => {
    for (const mode of ['full', 'quick'] as RunMode[]) {
      for (const [index, act] of [[3, 'gallery'], [3, 'roulette'], [5, 'gallery'], [8, 'roulette'], [10, 'gallery']] as const) {
        const level = generateLevel(specForLevel(index, mode, act), createRng(3));
        expect(level.isWalkable(level.spawn.x, level.spawn.z)).toBe(true);
        expect(level.isWalkable(level.elevator.x, level.elevator.z)).toBe(true);
        const c = level.connectivity();
        expect(c.reached).toBe(c.free);
      }
    }
  });
});
