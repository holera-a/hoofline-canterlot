import type { EnemyDef } from '../content/enemies';
import type { Vec2 } from '../math/geometry';

/** Generic AI phases shared by all behaviours (each behaviour uses the ones it needs). */
export type EnemyPhase = 'move' | 'aim' | 'fire' | 'windup' | 'charge' | 'rest' | 'attack' | 'summon';

export class Enemy {
  readonly pos: Vec2;
  readonly vel: Vec2 = { x: 0, z: 0 };
  /** Knock-back velocity, decays quickly. */
  readonly knock: Vec2 = { x: 0, z: 0 };
  readonly facing: Vec2 = { x: 1, z: 0 };
  hp: number;
  readonly maxHp: number;
  phase: EnemyPhase = 'move';
  phaseTime = 0;
  /** General purpose timer used by behaviours (fire cooldown, attack cooldown...). */
  timer = 0;
  counter = 0;
  /** Seconds the hit-flash is still visible. */
  flash = 0;
  /** Seconds since spawn, used for the pop-in animation. */
  age = 0;
  touchCooldown = 0;
  /** Seconds the enemy is stunned (door slam): it neither moves nor acts. */
  stun = 0;
  /** True when the last move bumped into a wall (used by the wolf charge). */
  blocked = false;
  /** Direction locked at the start of a charge. */
  readonly lockDir: Vec2 = { x: 1, z: 0 };
  /** Boss: highest stage (1-3) reached so far; each new stage gives the player a breather. */
  stageSeen = 1;
  /** Boss attack index. */
  pattern = 0;
  /** Name of the boss attack currently being performed. */
  attack = '';
  /** Hotline-Miami style awareness: idle guards, patrols, and alerted hunters. */
  alert: 'idle' | 'patrol' | 'alerted' = 'alerted';
  /** Patrol route (empty for guards that stand still). */
  waypoints: Vec2[] = [];
  waypointIndex = 0;
  /** Index of the room the enemy was placed in (-1 = none). */
  room = -1;
  /** Look variant for the renderer (e.g. how battered Postmare Parcel is). */
  variant = 0;

  constructor(
    readonly id: number,
    readonly def: EnemyDef,
    x: number,
    z: number,
    hpScale = 1,
  ) {
    this.pos = { x, z };
    this.maxHp = Math.max(1, Math.round(def.hp * hpScale));
    this.hp = this.maxHp;
  }

  get radius(): number {
    return this.def.radius;
  }

  get alive(): boolean {
    return this.hp > 0;
  }

  setPhase(phase: EnemyPhase, time = 0): void {
    this.phase = phase;
    this.phaseTime = time;
  }
}
