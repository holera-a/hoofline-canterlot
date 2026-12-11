import type { Vec2 } from '../math/geometry';

/** A coin ("bit") dropped by a dead enemy. */
export class Pickup {
  readonly pos: Vec2;
  readonly vel: Vec2;
  age = 0;
  dead = false;

  constructor(
    readonly id: number,
    x: number,
    z: number,
    vx: number,
    vz: number,
    readonly value: number,
  ) {
    this.pos = { x, z };
    this.vel = { x: vx, z: vz };
  }
}
