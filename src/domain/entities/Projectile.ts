import type { WeaponId } from '../content/weapons';
import type { Vec2 } from '../math/geometry';

export type ProjectileOwner = 'player' | 'enemy';

export interface ProjectileInit {
  id: number;
  owner: ProjectileOwner;
  x: number;
  z: number;
  vx: number;
  vz: number;
  damage: number;
  radius: number;
  life: number;
  color: number;
  pierce?: number;
  bounce?: number;
  explode?: number;
  knock?: number;
  crit?: boolean;
  rainbow?: boolean;
  spin?: boolean;
  weapon?: WeaponId;
}

/** A bullet, bolt, pellet or thrown horseshoe. Pure state: it knows nothing about rendering. */
export class Projectile {
  readonly id: number;
  readonly owner: ProjectileOwner;
  readonly pos: Vec2;
  readonly vel: Vec2;
  damage: number;
  readonly radius: number;
  life: number;
  readonly color: number;
  pierceLeft: number;
  bounceLeft: number;
  readonly explode: number;
  readonly knock: number;
  readonly crit: boolean;
  readonly rainbow: boolean;
  readonly spin: boolean;
  readonly weapon: WeaponId | null;
  /** Enemies already hit (so piercing bullets never hit the same enemy twice). */
  readonly hitIds = new Set<number>();
  age = 0;
  dead = false;

  constructor(init: ProjectileInit) {
    this.id = init.id;
    this.owner = init.owner;
    this.pos = { x: init.x, z: init.z };
    this.vel = { x: init.vx, z: init.vz };
    this.damage = init.damage;
    this.radius = init.radius;
    this.life = init.life;
    this.color = init.color;
    this.pierceLeft = init.pierce ?? 0;
    this.bounceLeft = init.bounce ?? 0;
    this.explode = init.explode ?? 0;
    this.knock = init.knock ?? 0;
    this.crit = init.crit ?? false;
    this.rainbow = init.rainbow ?? false;
    this.spin = init.spin ?? false;
    this.weapon = init.weapon ?? null;
  }
}
