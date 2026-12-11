import { describe, expect, it } from 'vitest';
import {
  angleDiff, distPointToSegment, lineOfSight, makeBox, pushCircleOutOfBox, raycastBoxes, segmentVsBox,
} from '../src/domain/math/geometry';

describe('segmentVsBox', () => {
  const box = makeBox(0, 0, 2, 2); // x,z in [-1, 1]

  it('hits a box head-on and reports the normal', () => {
    const hit = segmentVsBox(-5, 0, 5, 0, box)!;
    expect(hit.t).toBeCloseTo(0.4);
    expect(hit.nx).toBe(-1);
    expect(hit.nz).toBe(0);
  });

  it('reports the opposite normal when coming from the other side', () => {
    expect(segmentVsBox(5, 0, -5, 0, box)!.nx).toBe(1);
  });

  it('hits the front/back faces with a Z normal', () => {
    const hit = segmentVsBox(0, -5, 0, 5, box)!;
    expect(hit.nz).toBe(-1);
    expect(hit.nx).toBe(0);
  });

  it('misses when the segment stops short or passes beside', () => {
    expect(segmentVsBox(-5, 0, -2, 0, box)).toBeNull();
    expect(segmentVsBox(-5, 3, 5, 3, box)).toBeNull();
  });

  it('returns t = 0 when starting inside', () => {
    expect(segmentVsBox(0, 0, 5, 0, box)!.t).toBe(0);
  });
});

describe('lineOfSight / raycastBoxes', () => {
  const boxes = [makeBox(0, 0, 2, 2), makeBox(10, 0, 2, 2)];
  it('is blocked by a box between the points', () => {
    expect(lineOfSight(-5, 0, 5, 0, boxes)).toBe(false);
    expect(lineOfSight(-5, 5, 5, 5, boxes)).toBe(true);
  });
  it('returns the closest hit', () => {
    expect(raycastBoxes(-5, 0, 20, 0, boxes)!.t).toBeCloseTo(4 / 25);
  });
});

describe('pushCircleOutOfBox', () => {
  const box = makeBox(0, 0, 2, 2);
  it('pushes a touching circle out along the closest direction', () => {
    const pos = { x: 1.2, z: 0 };
    expect(pushCircleOutOfBox(pos, 0.5, box)).toBe(true);
    expect(pos.x).toBeCloseTo(1.5);
  });
  it('does nothing when there is no overlap', () => {
    const pos = { x: 3, z: 0 };
    expect(pushCircleOutOfBox(pos, 0.5, box)).toBe(false);
    expect(pos.x).toBe(3);
  });
  it('rescues a circle whose centre is inside the box', () => {
    const pos = { x: 0.9, z: 0.1 };
    pushCircleOutOfBox(pos, 0.5, box);
    expect(pos.x).toBeCloseTo(1.5);
  });
});

describe('small helpers', () => {
  it('angleDiff takes the short way around the circle', () => {
    expect(angleDiff(0.1, -0.1)).toBeCloseTo(-0.2);
    expect(angleDiff(Math.PI - 0.1, -Math.PI + 0.1)).toBeCloseTo(0.2);
  });
  it('distPointToSegment measures to the closest point of the segment', () => {
    expect(distPointToSegment(0, 3, -5, 0, 5, 0)).toBeCloseTo(3);
    expect(distPointToSegment(8, 0, -5, 0, 5, 0)).toBeCloseTo(3);
  });
});
