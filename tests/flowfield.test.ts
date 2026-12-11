import { describe, expect, it } from 'vitest';
import { FlowField, UNREACHED } from '../src/domain/math/flowfield';
import { makeBox } from '../src/domain/math/geometry';

describe('FlowField (BFS)', () => {
  it('distance is 0 at the target and grows with distance', () => {
    const ff = new FlowField(-10, -10, 20, 20, 1);
    ff.compute(0.5, 0.5);
    expect(ff.distanceAt(0.5, 0.5)).toBe(0);
    expect(ff.distanceAt(5.5, 0.5)).toBe(5);
    expect(ff.distanceAt(5.5, 5.5)).toBe(5); // diagonal steps cost 1
  });

  it('routes around a wall instead of through it', () => {
    const ff = new FlowField(-10, -10, 20, 20, 1);
    ff.blockBoxes([makeBox(0, -2, 1, 16)], 0.3); // wall with a gap at z > 6
    ff.compute(5.5, 0.5);
    expect(ff.distanceAt(-5.5, 0.5)).toBeGreaterThan(11 + 2);
    expect(ff.directionAt(-3.5, 0.5)!.z).toBeGreaterThan(0.3);
  });

  it('reports unreachable cells behind a complete wall', () => {
    const ff = new FlowField(-5, -5, 10, 10, 1);
    ff.blockBoxes([makeBox(0, 0, 0.5, 10)], 0.4);
    ff.compute(3.5, 0.5);
    expect(ff.distanceAt(-3.5, 0.5)).toBe(UNREACHED);
  });

  it('never walks into blocked cells while following the field', () => {
    const ff = new FlowField(-10, -10, 20, 20, 1);
    ff.blockBoxes([makeBox(0, 0, 4, 4)], 0.3);
    ff.compute(6.5, 0.5);
    let x = -6.5;
    let z = 0.5;
    for (let i = 0; i < 60; i++) {
      const d = ff.directionAt(x, z);
      if (!d) break;
      x += d.x * 0.4;
      z += d.z * 0.4;
      expect(ff.isBlocked(ff.cellX(x), ff.cellZ(z))).toBe(false);
    }
    expect(Math.hypot(x - 6.5, z - 0.5)).toBeLessThan(1.5);
  });
});
