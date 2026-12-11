import type { Vec2 } from '../math/geometry';

/** What a pickup is: a coin ("bit") or a healing apple. */
export type PickupKind = 'bit' | 'apple';

/** A coin ("bit") or an apple dropped by a dead enemy. */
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
    readonly kind: PickupKind = 'bit',
  ) {
    this.pos = { x, z };
    this.vel = { x: vx, z: vz };
  }
}
