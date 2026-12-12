import { type FlowField, UNREACHED } from '../domain/math/flowfield';
import { dist, type Vec2 } from '../domain/math/geometry';
import type { Level } from '../domain/world/Level';
import type { GameWorld } from './GameWorld';
import { createRng, type Rng } from '../domain/math/rng';
import { IDLE_INTENT, type PlayerIntent } from './PlayerIntent';

/**
 * A simple bot that produces a PlayerIntent exactly like the keyboard would.
 * It drives the attract mode behind the title screen and the automated
 * play-through tests. Because the game only knows "intents", swapping the
 * human for a bot needs no change in the simulation (Ports & Adapters).
 */
export class Autopilot {
  /** The generator is injectable so tests can replay the exact same bot behaviour. */
  constructor(private readonly rng: Rng = createRng()) {}

  private nav: FlowField | null = null;
  private navLevel: Level | null = null;
  private navColliders = -1;
  private navCover = -1;
  private navTimer = 0;
  private weaponTimer = 3;
  private strafe = 1;
  private strafeTimer = 1;
  private dashTimer = 2;

  intent(world: GameWorld, dt: number): PlayerIntent {
    const p = world.player;
    const level = world.level;
    this.ensureNavigator(level);
    this.navTimer -= dt;
    this.strafeTimer -= dt;
    this.weaponTimer -= dt;
    this.dashTimer -= dt;
    if (this.strafeTimer <= 0) {
      this.strafe = -this.strafe;
      this.strafeTimer = 0.8 + this.rng.next() * 1.2;
    }

    // ---- BFS distance field FROM THE PLAYER: tells which enemies can be reached at all ----
    if (this.nav && this.navTimer <= 0) {
      this.navTimer = 0.3;
      this.nav.compute(p.pos.x, p.pos.z);
    }

    // ---- choose a destination: the portal when cleared, otherwise the nearest REACHABLE enemy ----
    let target: Vec2 | null = null;
    let enemyTarget = false;
    if (world.phase === 'cleared') {
      target = world.portal;
    } else if (this.nav) {
      let best = Infinity;
      for (const e of world.enemies) {
        if (!e.alive) continue;
        const d = this.reachDistance(e.pos);
        if (d >= UNREACHED) continue;
        if (d < best) {
          best = d;
          target = e.pos;
          enemyTarget = true;
        }
      }
    }
    // ---- hurt: a reachable apple nearby beats the next fight ----
    if (this.nav && world.phase !== 'cleared' && p.hp < p.maxHp) {
      let best = 14;
      for (const c of world.pickups) {
        if (c.dead || c.kind !== 'apple') continue;
        const d = this.reachDistance(c.pos);
        if (d < best) {
          best = d;
          target = c.pos;
          enemyTarget = false;
        }
      }
    }
    if (!target) {
      // nothing reachable: wait in place (e.g. enemies are still spawning)
      return { ...IDLE_INTENT, aimX: p.pos.x, aimZ: p.pos.z + 1 };
    }

    const d = dist(p.pos.x, p.pos.z, target.x, target.z);
    const los = level.hasLineOfSight(p.pos.x, p.pos.z, target.x, target.z);

    let moveX = 0;
    let moveZ = 0;
    const toX = (target.x - p.pos.x) / (d || 1);
    const toZ = (target.z - p.pos.z) / (d || 1);
    if (enemyTarget && los && d < 14) {
      if (d < 5) {
        moveX = -toX * 0.8 + -toZ * this.strafe;
        moveZ = -toZ * 0.8 + toX * this.strafe;
      } else if (d > 9) {
        moveX = toX;
        moveZ = toZ;
      } else {
        moveX = -toZ * this.strafe;
        moveZ = toX * this.strafe;
      }
    } else {
      // Walk the BFS field backwards from the target until we are next to the player:
      // that cell is the first step of the shortest path.
      const step = this.firstStep(target, p.pos);
      moveX = step.x - p.pos.x;
      moveZ = step.z - p.pos.z;
    }

    // ---- anti-stuck: if the bot has not moved for a second, take a random step to free itself ----
    const moved = dist(p.pos.x, p.pos.z, this.lastPos.x, this.lastPos.z);
    this.lastPos = { x: p.pos.x, z: p.pos.z };
    this.stuckTime = moved < 0.01 && !(enemyTarget && los) ? this.stuckTime + dt : 0;
    if (this.stuckTime > 1) {
      if (this.stuckTime > 1.6) this.stuckTime = 0;
      const a = this.rng.range(0, Math.PI * 2);
      moveX = Math.cos(a);
      moveZ = Math.sin(a);
    }

    // ---- weapons ----
    let weaponSlot: number | null = null;
    if (this.weaponTimer <= 0) {
      this.weaponTimer = 4 + this.rng.next() * 4;
      weaponSlot = this.rng.int(0, p.ownedWeapons().length - 1);
    }

    const shooting = enemyTarget && los && d < 18;
    return {
      moveX, moveZ,
      aimX: enemyTarget ? target.x : p.pos.x + moveX,
      aimZ: enemyTarget ? target.z : p.pos.z + moveZ,
      fire: shooting,
      dash: enemyTarget && d < 2.4 && this.dashTimer <= 0 && ((this.dashTimer = 3), true),
      kick: enemyTarget && d < 2.2,
      weaponSlot, weaponCycle: 0, swapWeapon: false,
    };
  }

  /**
   * Path distance to a point; an enemy squeezed between furniture can stand in a cell the (inflated)
   * navigation grid calls blocked, so the neighbouring cells count too.
   */
  private reachDistance(pos: Vec2): number {
    if (!this.nav) return UNREACHED;
    let best = this.nav.distanceAt(pos.x, pos.z);
    if (best < UNREACHED) return best;
    for (const r of [1, 2]) {
      for (let a = 0; a < 8; a++) {
        const ang = (a / 8) * Math.PI * 2;
        best = Math.min(best, this.nav.distanceAt(pos.x + Math.cos(ang) * r, pos.z + Math.sin(ang) * r));
      }
      if (best < UNREACHED) return best;
    }
    return best;
  }

  private lastPos: Vec2 = { x: 0, z: 0 };
  private stuckTime = 0;

  private firstStep(target: Vec2, from: Vec2): Vec2 {
    if (!this.nav) return target;
    let pos: Vec2 = this.reachablePoint(target);
    for (let i = 0; i < 400 && this.nav.distanceAt(pos.x, pos.z) > 1; i++) {
      const next = this.nav.nextCell(pos.x, pos.z);
      if (!next) break;
      pos = next;
    }
    return this.nav.distanceAt(pos.x, pos.z) > 1 ? from : pos;
  }

  /**
   * The point itself when its cell is reachable, otherwise the closest reachable point on a small ring
   * around it (an enemy wedged between furniture stands in a cell the grid calls blocked).
   */
  private reachablePoint(pos: Vec2): Vec2 {
    if (!this.nav || this.nav.distanceAt(pos.x, pos.z) < UNREACHED) return pos;
    let best = pos;
    let bestD = UNREACHED;
    for (const r of [1, 2]) {
      for (let a = 0; a < 8; a++) {
        const ang = (a / 8) * Math.PI * 2;
        const q = { x: pos.x + Math.cos(ang) * r, z: pos.z + Math.sin(ang) * r };
        const d = this.nav.distanceAt(q.x, q.z);
        if (d < bestD) { bestD = d; best = q; }
      }
      if (bestD < UNREACHED) break;
    }
    return best;
  }

  private ensureNavigator(level: Level): void {
    // the grid is rebuilt when a VIP door opens (collider count) or when the boss shuffles the pillars
    if (this.navLevel !== level || this.navColliders !== level.colliders.length || this.navCover !== level.coverVersion) {
      this.navLevel = level;
      this.navColliders = level.colliders.length;
      this.navCover = level.coverVersion;
      this.nav = level.createNavigator();
    }
  }
}
