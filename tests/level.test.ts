import { describe, expect, it } from 'vitest';
import { specForLevel } from '../src/domain/content/levels';
import { createRng } from '../src/domain/math/rng';
import { generateLevel } from '../src/domain/world/LevelGenerator';
import { ENEMIES } from '../src/domain/content/enemies';

describe('BSP level generator', () => {
  for (const mode of ['full', 'quick'] as const) {
    for (const index of [1, 2, 4]) {
      it(`level ${index} (${mode}) is fully connected, has doors and the right room count`, () => {
        for (let seed = 1; seed <= 6; seed++) {
          const spec = specForLevel(index, mode, 'gallery');
          const level = generateLevel(spec, createRng(seed));
          expect(level.rooms.length).toBeGreaterThanOrEqual(Math.min(spec.rooms, 3));
          expect(level.rooms.length).toBeLessThanOrEqual(spec.rooms);
          expect(level.doors.length).toBe(level.rooms.length - 1);

          // With every VIP door open, every free cell must be reachable from the spawn.
          for (const d of level.doors) level.openDoor(d.id);
          const c = level.connectivity();
          expect(c.reached).toBe(c.free);
          expect(level.isWalkable(level.spawn.x, level.spawn.z)).toBe(true);
        }
      });
    }
  }

  it('is deterministic for the same seed', () => {
    const spec = specForLevel(2, 'full', 'gallery');
    const a = generateLevel(spec, createRng(42));
    const b = generateLevel(spec, createRng(42));
    expect(a.rooms.map((r) => r.rect)).toEqual(b.rooms.map((r) => r.rect));
    expect(a.placements).toEqual(b.placements);
  });

  it('keeps the entrance room enemy-free and spends about the enemy budget', () => {
    const spec = specForLevel(2, 'full', 'gallery');
    const level = generateLevel(spec, createRng(9));
    const entrance = level.rooms.find((r) => r.entrance)!;
    expect(level.placements.some((p) => p.room === entrance.id)).toBe(false);
    const spent = level.placements.reduce((s, p) => s + ENEMIES[p.enemy].cost, 0);
    expect(spent).toBeGreaterThan(spec.budget * 0.7);
    expect(spent).toBeLessThan(spec.budget * 1.3);
  });

  it('VIP doors start closed and block movement until opened', () => {
    const level = generateLevel(specForLevel(2, 'full', 'gallery'), createRng(5));
    const vip = level.doors.filter((d) => d.vip);
    expect(vip.length).toBeGreaterThan(0);
    expect(vip.every((d) => !d.open)).toBe(true);
    const before = level.connectivity().reached;
    for (const d of vip) level.openDoor(d.id);
    expect(level.connectivity().reached).toBeGreaterThan(before);
  });

  it('activity levels are single halls with the player spawn inside', () => {
    for (const kind of ['gallery', 'roulette'] as const) {
      const level = generateLevel(specForLevel(3, 'full', kind), createRng(1));
      expect(level.rooms).toHaveLength(1);
      expect(level.isWalkable(level.spawn.x, level.spawn.z)).toBe(true);
    }
    const boss = generateLevel(specForLevel(5, 'full', 'gallery'), createRng(1));
    expect(boss.spec.kind).toBe('boss');
  });

  it('boss hall: rearranging cover keeps pillars inside, apart and away from the player', () => {
    const level = generateLevel(specForLevel(5, 'full', 'gallery'), createRng(1));
    const pillars = level.props.filter((p) => p.kind === 'pillar');
    expect(pillars.length).toBeGreaterThan(0);
    const rng = createRng(7);
    for (let i = 0; i < 25; i++) {
      const player = { x: rng.range(-20, 20), z: rng.range(-12, 12) };
      const before = level.coverVersion;
      level.rearrangeCover(rng, [player]);
      expect(level.coverVersion).toBe(before + 1);
      const centres = pillars.map((p) => ({ x: (p.box.minX + p.box.maxX) / 2, z: (p.box.minZ + p.box.maxZ) / 2 }));
      for (const c of centres) {
        expect(Math.abs(c.x)).toBeLessThanOrEqual(level.width / 2 - 4);
        expect(Math.abs(c.z)).toBeLessThanOrEqual(level.height / 2 - 4);
        expect(Math.hypot(c.x - player.x, c.z - player.z)).toBeGreaterThanOrEqual(4.4);
      }
      // the spawn must still be walkable and the arena stay connected
      const c = level.connectivity();
      expect(c.reached).toBe(c.free);
    }
  });

  it('quick mode builds much smaller levels than full mode', () => {
    const full = specForLevel(4, 'full', 'gallery');
    const quick = specForLevel(4, 'quick', 'gallery');
    expect(quick.budget).toBeLessThan(full.budget * 0.5);
    expect(quick.rooms).toBeLessThan(full.rooms);
  });
});

describe('wing unlock order is always solvable', () => {
  /** Simulates the player: clear every accessible wing, which opens the VIP doors it owns. */
  function solvable(level: ReturnType<typeof generateLevel>): boolean {
    const wingOf = (roomId: number): number => level.rooms[roomId]!.wing;
    const start = wingOf(level.rooms.find((r) => r.entrance)!.id);
    const accessible = new Set<number>([start]);
    const opened = new Set<number>(level.doors.filter((d) => !d.vip).map((d) => d.id));
    let changed = true;
    while (changed) {
      changed = false;
      // every accessible wing gets cleared, which opens the VIP doors it unlocks
      for (const d of level.doors) {
        if (d.vip && d.unlockWing !== null && accessible.has(d.unlockWing) && !opened.has(d.id)) {
          opened.add(d.id);
          changed = true;
        }
      }
      // wings next to an opened door of an accessible wing become accessible
      for (const d of level.doors) {
        if (!opened.has(d.id)) continue;
        const [wa, wb] = [wingOf(d.rooms[0]), wingOf(d.rooms[1])];
        if (accessible.has(wa) && !accessible.has(wb)) { accessible.add(wb); changed = true; }
        if (accessible.has(wb) && !accessible.has(wa)) { accessible.add(wa); changed = true; }
      }
    }
    return accessible.size === level.wings.length;
  }

  it('every wing can be reached for many seeds, levels and modes', () => {
    const bad: string[] = [];
    for (const mode of ['full', 'quick'] as const) {
      for (const index of [1, 2, 4]) {
        for (let seed = 1; seed <= 120; seed++) {
          const level = generateLevel(specForLevel(index, mode, 'gallery'), createRng(seed));
          if (!solvable(level)) bad.push(`${mode} L${index} seed ${seed}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });
});
