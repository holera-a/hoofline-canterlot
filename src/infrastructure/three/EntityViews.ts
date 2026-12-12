import {
  AdditiveBlending, BoxGeometry, Color, ConeGeometry, DoubleSide, Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D,
  RingGeometry, Scene, TorusGeometry, CylinderGeometry, PlaneGeometry, SphereGeometry,
} from 'three';
import type { Texture } from 'three';
import type { EnemyId } from '../../domain/content/enemies';
import type { WeaponId } from '../../domain/content/weapons';
import type { Enemy } from '../../domain/entities/Enemy';
import type { GameWorld } from '../../application/GameWorld';
import { angleDiff } from '../../domain/math/geometry';
import { PlayerOutfit } from './outfit';
import { animateRig, buildEnemy, buildPlayer, buildWeaponModel, glowMaterial, newAnimState, type AnimState, type CreatureRig } from './models';

const MAX_PROJECTILES = 600;
/** Player model scale; matches the head / rump collision circles in PlayerSystem. */
const PLAYER_SCALE = 1.12;
/** How far the drawn pony reaches in front of (snout, horn) and behind (tail) its collision circle. */
const HEAD_REACH = 2.0;
const TAIL_REACH = 1.55;
/** Half-width of the head / rump used for the side rays. */
const BODY_HALF_WIDTH = 0.35;
const MAX_PICKUPS = 400;
const MAX_APPLES = 32;
const TRAIL_BEADS = 28;
const WHITE = new Color(1, 1, 1);
/** How far (world units) the Blueprint reveals unseen enemies. */
const BLUEPRINT_RANGE = 26;

interface EnemyView {
  rig: CreatureRig;
  walk: number;
  lastX: number;
  lastZ: number;
  heading: number;
  shown: number; // 0..1 fade/pop scale for line-of-sight reveal
  bar: Mesh;
  barBack: Mesh;
  alertMark: Mesh;
  /** Reused animation inputs. */
  anim: AnimState;
  /** Clock time when the enemy last noticed the player (for the head-snap). */
  alertAt: number;
  wasAlerted: boolean;
  /** Sniper laser sight (created lazily). */
  laser?: Mesh;
  /** Blueprint blip: a floor arrow showing where an unseen enemy is heading. */
  blip?: Mesh;
}

/** Draws every moving thing of the current world: player, enemies, bolts, coins, spawn/hazard rings. */
export class EntityViews {
  readonly group = new Group();
  private readonly player = buildPlayer();
  private playerHeading = 0;
  private readonly playerAnim = newAnimState();
  private prevInvulnerable = 0;
  private hurtLeft = 0;
  private hopLeft = 0;
  /** Alicorn light trail: a ring of glowing beads that shrink and drift as the hero runs. */
  private readonly trail: Mesh[] = [];
  private trailNext = 0;
  private trailClock = 0;
  private playerWalk = 0;
  /** Visual shift along the heading that keeps the head and tail out of walls. */
  private playerShift = 0;
  private readonly weaponModels = new Map<WeaponId, Group>();
  private weaponHolder = new Group();
  private weaponShown: WeaponId | null = null;
  private readonly halo: Mesh;
  /** Upgrades worn by the hero (see outfit.ts). */
  private readonly outfit: PlayerOutfit;
  private readonly boltGlow: InstancedMesh;
  private readonly enemies = new Map<number, EnemyView>();
  private readonly bolts: InstancedMesh;
  private readonly coins: InstancedMesh;
  private readonly apples: InstancedMesh;
  private readonly appleLeaves: InstancedMesh;
  private readonly appleGlow: InstancedMesh;
  private readonly warnRings: Mesh[] = [];
  private readonly dummy = new Object3D();
  private readonly color = new Color();
  private readonly coreColor = new Color();
  /** Enemies that are in view of the player are drawn; others stay hidden (Hotline Miami fog of war). */
  hideOutOfSight = true;

  constructor(scene: Scene, tracerTexture: Texture) {
    scene.add(this.group);
    this.player.root.traverse((o) => { if (o instanceof Mesh && !o.userData.outline) o.castShadow = true; });
    this.group.add(this.player.root);

    this.weaponHolder.position.set(0.1, 2.0, 0);
    this.player.root.add(this.weaponHolder);
    this.outfit = new PlayerOutfit(this.player, this.weaponHolder);
    this.halo = new Mesh(new TorusGeometry(1.1, 0.07, 6, 28), glowMaterial(0xffffff, 1.8));
    this.halo.rotation.x = Math.PI / 2;
    this.halo.position.y = 0.2;
    this.group.add(this.halo);

    const boltMat = new MeshBasicMaterial({ toneMapped: false });
    this.bolts = new InstancedMesh(new BoxGeometry(1, 0.28, 0.28), boltMat, MAX_PROJECTILES);
    this.bolts.frustumCulled = false;
    this.bolts.count = 0;
    const glowGeo = new PlaneGeometry(1, 1);
    glowGeo.rotateX(-Math.PI / 2);
    this.boltGlow = new InstancedMesh(glowGeo, new MeshBasicMaterial({ map: tracerTexture, transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false }), MAX_PROJECTILES);
    this.boltGlow.frustumCulled = false;
    this.boltGlow.renderOrder = 6;
    this.boltGlow.count = 0;
    const coinMat = new MeshStandardMaterial({ color: 0xf0b92a, roughness: 0.25, metalness: 0.95, emissive: new Color(0x6a4a00), emissiveIntensity: 0.5 });
    this.coins = new InstancedMesh(new CylinderGeometry(0.34, 0.34, 0.1, 10), coinMat, MAX_PICKUPS);
    this.coins.frustumCulled = false;
    this.coins.count = 0;
    // healing apples: shiny red body, green leaf, and a soft pulsing halo on the floor
    const appleMat = new MeshStandardMaterial({ color: 0xe0202e, roughness: 0.3, metalness: 0.1, emissive: new Color(0x5a0008), emissiveIntensity: 0.9 });
    const appleGeo = new SphereGeometry(0.42, 14, 10);
    appleGeo.scale(1, 0.9, 1);
    this.apples = new InstancedMesh(appleGeo, appleMat, MAX_APPLES);
    const leafGeo = new BoxGeometry(0.34, 0.05, 0.16);
    leafGeo.translate(0.16, 0.42, 0);
    this.appleLeaves = new InstancedMesh(leafGeo, new MeshStandardMaterial({ color: 0x3fd14a, emissive: new Color(0x0f4a12), roughness: 0.6 }), MAX_APPLES);
    const haloGeo = new PlaneGeometry(2.2, 2.2);
    haloGeo.rotateX(-Math.PI / 2);
    this.appleGlow = new InstancedMesh(haloGeo, new MeshBasicMaterial({ map: tracerTexture, color: 0xff4a5a, transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false }), MAX_APPLES);
    for (const m of [this.apples, this.appleLeaves, this.appleGlow]) { m.frustumCulled = false; m.count = 0; }
    const bead = new SphereGeometry(0.28, 8, 6);
    for (let i = 0; i < TRAIL_BEADS; i++) {
      const m = new Mesh(bead, new MeshBasicMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false }));
      m.visible = false;
      m.userData.life = 0;
      this.group.add(m);
      this.trail.push(m);
    }
    this.group.add(this.bolts, this.boltGlow, this.coins, this.apples, this.appleLeaves, this.appleGlow);

    const ringGeo = new RingGeometry(0.9, 1, 36);
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 40; i++) {
      const m = new Mesh(ringGeo, new MeshBasicMaterial({ transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false, blending: AdditiveBlending }));
      m.visible = false;
      this.group.add(m);
      this.warnRings.push(m);
    }
  }

  /** Clears everything tied to a previous world. */
  reset(): void {
    for (const v of this.enemies.values()) this.removeEnemyView(v);
    this.enemies.clear();
  }

  /** Detaches every mesh of an enemy view (body, health bar, alert mark, sniper laser, Blueprint blip). */
  private removeEnemyView(v: EnemyView): void {
    v.rig.root.removeFromParent();
    v.bar.removeFromParent();
    v.barBack.removeFromParent();
    v.alertMark.removeFromParent();
    v.laser?.removeFromParent();
    v.blip?.removeFromParent();
  }

  /** A little victory hop of the hero (jackpot on the reels, level cleared). */
  celebrate(): void {
    this.hopLeft = 0.9;
  }

  get playerRig(): CreatureRig {
    return this.player;
  }

  /** The live rig of an enemy (used to tear it apart when it dies). */
  rigOf(id: number): CreatureRig | null {
    return this.enemies.get(id)?.rig ?? null;
  }

  private getEnemyView(e: Enemy): EnemyView {
    let v = this.enemies.get(e.id);
    if (v) return v;
    const rig = buildEnemy(e.def.id as EnemyId, e.variant);
    const barBack = new Mesh(new BoxGeometry(1.6, 0.12, 0.12), new MeshBasicMaterial({ color: 0x220018, toneMapped: false }));
    const bar = new Mesh(new BoxGeometry(1.6, 0.14, 0.14), glowMaterial(0xff2b6b, 1.5));
    const alertMark = new Mesh(new BoxGeometry(0.22, 0.7, 0.22), glowMaterial(0xff3a2a, 2.2));
    for (const m of [barBack, bar, alertMark]) m.visible = false;
    rig.root.traverse((o) => { if (o instanceof Mesh && !o.userData.outline) o.castShadow = true; });
    this.group.add(rig.root, barBack, bar, alertMark);
    v = { rig, walk: Math.random() * 6, lastX: e.pos.x, lastZ: e.pos.z, heading: 0, shown: 0, bar, barBack, alertMark, anim: newAnimState(), alertAt: -9, wasAlerted: e.alert === 'alerted' };
    this.enemies.set(e.id, v);
    return v;
  }

  update(world: GameWorld, t: number, dt: number, showPlayer: boolean): void {
    this.updatePlayer(world, t, dt, showPlayer);
    this.updateEnemies(world, t, dt);
    this.updateBolts(world, t);
    this.updateCoins(world, t);
    this.updateRings(world, t);
  }

  // ---------------------------------------------------------------- player
  private updatePlayer(world: GameWorld, t: number, dt: number, show: boolean): void {
    const p = world.player;
    const rig = this.player;
    rig.root.visible = show;
    this.halo.visible = show && (p.invincible || p.hasBuff('fury'));
    if (!show) return;
    const speed = Math.hypot(p.vel.x, p.vel.z);
    this.playerWalk += dt * (4 + speed * 1.1);
    const targetHeading = -p.aim; // rotation.y turns +X toward -Z
    this.playerHeading += angleDiff(this.playerHeading, targetHeading) * Math.min(1, dt * 18);
    // The collision body is a circle, but the pony is long: cast rays from the body along the heading
    // and slide the model back (or forward) so the snout, horn and tail never poke into a wall.
    const hx = Math.cos(-this.playerHeading);
    const hz = Math.sin(-this.playerHeading);
    const front = this.clearance(world, p.pos.x, p.pos.z, hx, hz, HEAD_REACH);
    const back = this.clearance(world, p.pos.x, p.pos.z, -hx, -hz, TAIL_REACH);
    let shift = -(HEAD_REACH - front) + (TAIL_REACH - back);
    if (front < HEAD_REACH && back < TAIL_REACH) shift = (front - back) * 0.5 - (HEAD_REACH - TAIL_REACH) * 0.5; // squeezed: centre it
    shift = Math.max(-1.5, Math.min(1.5, shift));
    this.playerShift += (shift - this.playerShift) * Math.min(1, dt * 20);
    rig.root.position.set(p.pos.x + hx * this.playerShift, 0, p.pos.z + hz * this.playerShift);
    rig.root.rotation.y = this.playerHeading;
    const blink = p.invulnerable > 0 && p.dashTime <= 0 && Math.floor(t * 20) % 2 === 0;
    rig.root.visible = !blink;
    // dash = stretched; the rest (kick rear-up, recoil, horn spark, alicorn wings, flinch, hop) is in animateRig
    const stretch = p.dashTime > 0 ? 1.35 : 1;
    rig.root.scale.set(PLAYER_SCALE * stretch, PLAYER_SCALE / (stretch * 0.9 + 0.1), PLAYER_SCALE);
    const a = this.playerAnim;
    if (p.invulnerable > this.prevInvulnerable + 0.3 && p.dashTime <= 0 && p.alive) this.hurtLeft = 0.35;
    this.prevInvulnerable = p.invulnerable;
    this.hurtLeft = Math.max(0, this.hurtLeft - dt);
    this.hopLeft = Math.max(0, this.hopLeft - dt);
    a.t = t;
    a.speed = speed;
    a.walk = this.playerWalk;
    a.flash = p.muzzle > 0 ? 0.25 : 0;
    a.glow = 0;
    a.attack = p.muzzle > 0 ? p.muzzle / 0.08 : 0;
    a.cast = Math.max(Math.min(1, p.muzzle * 12), a.cast - dt * 5);
    a.hurt = this.hurtLeft / 0.35;
    a.kick = p.kickAnim / 0.22;
    a.dash = p.dashTime > 0 ? 1 : 0;
    a.alicorn += ((p.hasBuff('alicorn') ? 1 : 0) - a.alicorn) * Math.min(1, dt * 4);
    a.hop = this.hopLeft / 0.9;
    animateRig(rig, a);
    this.updateTrail(p.hasBuff('alicorn') && speed > 1.5, p.pos.x, p.pos.z, t, dt);

    if (p.hasBuff('alicorn')) {
      this.halo.visible = true;
      (this.halo.material as MeshBasicMaterial).color.setHSL((t * 0.8) % 1, 1, 0.6).multiplyScalar(2);
    } else {
      (this.halo.material as MeshBasicMaterial).color.setHex(0xffd23f).multiplyScalar(1.8);
    }
    this.halo.position.set(p.pos.x, 0.2, p.pos.z);
    this.halo.scale.setScalar(1 + Math.sin(t * 8) * 0.06);

    if (this.weaponShown !== p.current) {
      this.weaponHolder.clear();
      let model = this.weaponModels.get(p.current);
      if (!model) {
        model = buildWeaponModel(p.current);
        this.weaponModels.set(p.current, model);
      }
      model.visible = false; // the floating weapon prop is not drawn: it only cluttered the hero's silhouette
      this.weaponHolder.add(model);
      this.weaponShown = p.current;
    }
    this.weaponHolder.position.set(0.9, 1.7 + Math.sin(t * 4) * 0.06, 0);
    // the weapon in hand is shown bigger as it levels up
    this.weaponHolder.scale.setScalar(1.25 + Math.min(5, p.weaponLevel(p.current) - 1) * 0.06);
    this.outfit.update(p, t);
    this.weaponHolder.rotation.z = p.muzzle > 0 ? 0.35 * p.muzzle : 0;
  }

  /** A rainbow-coloured light trail behind the hero while the alicorn power-up runs. */
  private updateTrail(on: boolean, x: number, z: number, t: number, dt: number): void {
    this.trailClock += dt;
    if (on && this.trailClock > 0.03) {
      this.trailClock = 0;
      const m = this.trail[this.trailNext]!;
      this.trailNext = (this.trailNext + 1) % TRAIL_BEADS;
      m.position.set(x, 1.1, z);
      m.userData.life = 1;
      (m.material as MeshBasicMaterial).color.setHSL((t * 0.9) % 1, 1, 0.6).multiplyScalar(2);
    }
    for (const m of this.trail) {
      const life = m.userData.life as number;
      if (life <= 0) { m.visible = false; continue; }
      const l = Math.max(0, life - dt * 1.8);
      m.userData.life = l;
      m.visible = l > 0;
      m.scale.setScalar(l * 1.3);
      m.position.y += dt * 0.5;
    }
  }

  /** Free distance (up to `reach`) along a direction, checked along the centre line and both flanks. */
  private clearance(world: GameWorld, x: number, z: number, dx: number, dz: number, reach: number): number {
    let free = reach;
    for (const side of [0, -BODY_HALF_WIDTH, BODY_HALF_WIDTH]) {
      const ox = x - dz * side;
      const oz = z + dx * side;
      const hit = world.level.raycast(ox, oz, ox + dx * reach, oz + dz * reach);
      if (hit) free = Math.min(free, hit.t * reach);
    }
    return free;
  }

  // --------------------------------------------------------------- enemies
  private updateEnemies(world: GameWorld, t: number, dt: number): void {
    const live = new Set<number>();
    const px = world.player.pos.x;
    const pz = world.player.pos.z;
    for (const e of world.enemies) {
      const v = this.getEnemyView(e);
      live.add(e.id);

      const visible = !this.hideOutOfSight || e.alert === 'alerted' && Math.hypot(e.pos.x - px, e.pos.z - pz) < 7
        || world.level.hasLineOfSight(px, pz, e.pos.x, e.pos.z) || e.def.id === 'discord' || !world.player.alive;
      v.shown += ((visible ? 1 : 0) - v.shown) * Math.min(1, dt * 14);
      const rig = v.rig;
      const s = v.shown;
      const spawnPop = Math.min(1, e.age / 0.25);
      rig.root.visible = s > 0.04;
      rig.root.position.set(e.pos.x, 0, e.pos.z);
      const base = (rig.root.userData.baseScale as number | undefined) ?? (rig.root.userData.baseScale = rig.root.scale.x);
      rig.root.scale.setScalar(base * s * spawnPop);

      const moved = Math.hypot(e.pos.x - v.lastX, e.pos.z - v.lastZ);
      v.lastX = e.pos.x;
      v.lastZ = e.pos.z;
      v.walk += moved * 2.2 + dt * 2;
      const target = -Math.atan2(e.facing.z, e.facing.x);
      v.heading += angleDiff(v.heading, target) * Math.min(1, dt * 12);
      rig.root.rotation.y = v.heading;
      const windup = e.phase === 'windup' || e.phase === 'aim' || e.phase === 'summon';
      const a = v.anim;
      const alertedNow = e.alert === 'alerted';
      if (alertedNow && !v.wasAlerted) v.alertAt = t;
      v.wasAlerted = alertedNow;
      a.t = t;
      a.speed = moved / Math.max(dt, 0.001);
      a.walk = v.walk;
      a.flash = e.flash > 0 ? 0.9 : 0;
      a.glow = windup ? 1 : alertedNow ? 0.35 : 0;
      a.attack = windup ? 1 : 0;
      a.cast = windup ? 1 : 0;
      a.hurt = e.flash / 0.12;
      a.alert = Math.max(0, 1 - (t - v.alertAt) / 0.7);
      a.look = alertedNow ? 0 : 1;
      a.far = Math.abs(e.pos.x - px) + Math.abs(e.pos.z - pz) > 36;
      animateRig(rig, a);
      rig.root.scale.y *= windup ? 1 + Math.sin(t * 40) * 0.04 : 1;

      // health bar for tough enemies, "!" marker when freshly alerted
      const showBar = e.maxHp > 2 && e.hp < e.maxHp && e.def.id !== 'discord' && v.shown > 0.5;
      v.bar.visible = v.barBack.visible = showBar;
      if (showBar) {
        const f = Math.max(0.001, e.hp / e.maxHp);
        v.barBack.position.set(e.pos.x, 3.2, e.pos.z - 1);
        v.bar.position.set(e.pos.x - (1 - f) * 0.8, 3.22, e.pos.z - 1);
        v.bar.scale.x = f;
      }
      if (e.def.id === 'sniper') this.updateLaser(world, e, v, t);
      this.updateBlip(world, e, v);
      const alerted = e.alert === 'alerted' && e.age < 0.9 && e.room >= 0;
      v.alertMark.visible = alerted && v.shown > 0.5;
      if (v.alertMark.visible) v.alertMark.position.set(e.pos.x, 3.4 + Math.sin(t * 20) * 0.1, e.pos.z);
    }
    for (const [id, v] of this.enemies) {
      if (live.has(id)) continue;
      this.removeEnemyView(v);
      this.enemies.delete(id);
    }
  }

  /**
   * The Blueprint passive: enemies that are out of sight but nearby are drawn as arrows on the floor
   * (through walls), amber when patrolling or standing guard, red once alerted, so you can read the next room.
   */
  private updateBlip(world: GameWorld, e: Enemy, v: EnemyView): void {
    const p = world.player;
    const harmless = e.def.id === 'pinata' || e.def.id === 'goldPinata';
    const near = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < BLUEPRINT_RANGE;
    const show = p.hasBlueprint && p.blueprintOn && p.alive && near && v.shown < 0.35 && !harmless && e.alive;
    if (!show) {
      if (v.blip) v.blip.visible = false;
      return;
    }
    if (!v.blip) {
      const geo = new ConeGeometry(0.5, 1.5, 3);
      geo.rotateZ(-Math.PI / 2);
      const mat = new MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.85, depthTest: false, depthWrite: false, toneMapped: false });
      v.blip = new Mesh(geo, mat);
      v.blip.renderOrder = 999;
      this.group.add(v.blip);
    }
    const alerted = e.alert === 'alerted';
    (v.blip.material as MeshBasicMaterial).color.setHex(alerted ? 0xff3a2a : e.alert === 'patrol' ? 0xffb347 : 0xe8d8a0);
    const k = 0.7 + Math.min(1, e.radius) * 0.7;
    v.blip.visible = true;
    v.blip.scale.setScalar(k);
    v.blip.position.set(e.pos.x, 0.2, e.pos.z);
    v.blip.rotation.y = -Math.atan2(e.facing.z, e.facing.x);
  }

  /** The sniper's red laser sight: visible while it aims, thicker and brighter once the aim is locked. */
  private updateLaser(world: GameWorld, e: Enemy, v: EnemyView, t: number): void {
    if (!v.laser) {
      v.laser = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0.8, blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
      v.laser.visible = false;
      this.group.add(v.laser);
    }
    const aiming = e.phase === 'aim' && v.shown > 0.5;
    v.laser.visible = aiming;
    if (!aiming) return;
    const ax = e.pos.x + e.facing.x * 0.9;
    const az = e.pos.z + e.facing.z * 0.9;
    const reach = 45;
    const hit = world.level.raycast(ax, az, ax + e.facing.x * reach, az + e.facing.z * reach);
    const len = Math.max(0.5, (hit ? hit.t : 1) * reach);
    const locked = e.phaseTime < 0.35;
    // the beam trembles (width flicker) until the aim locks; its direction stays the true line of fire
    const w = (locked ? 0.16 : 0.07) * (locked ? 1 : 1 + Math.sin(t * 61) * 0.3);
    v.laser.position.set(ax + e.facing.x * len / 2, 1.5, az + e.facing.z * len / 2);
    v.laser.rotation.set(0, -Math.atan2(e.facing.z, e.facing.x), 0);
    v.laser.scale.set(len, w, w);
    (v.laser.material as MeshBasicMaterial).opacity = locked ? 1 : 0.45 + Math.sin(t * 30) * 0.15;
  }

  // ----------------------------------------------------------- projectiles
  private updateBolts(world: GameWorld, t: number): void {
    let n = 0;
    for (const p of world.projectiles) {
      if (p.dead || n >= MAX_PROJECTILES) continue;
      const angle = Math.atan2(p.vel.z, p.vel.x);
      const speed = Math.hypot(p.vel.x, p.vel.z);
      const len = p.spin ? p.radius * 2.2 : Math.max(0.8, p.radius * 5);
      const thick = Math.max(0.5, p.radius * 2.4);
      if (p.rainbow) this.color.setHSL((t * 2 + p.id * 0.13) % 1, 1, 0.6);
      else this.color.setHex(p.color);

      // hot core: slim, almost white
      this.dummy.position.set(p.pos.x, 1.2, p.pos.z);
      if (p.spin) this.dummy.rotation.set(0, t * 18, 0);
      else this.dummy.rotation.set(0, -angle, 0);
      const coreThick = p.spin ? thick : thick * 0.5;
      this.dummy.scale.set(p.spin ? thick : len, coreThick, coreThick);
      this.dummy.updateMatrix();
      this.bolts.setMatrixAt(n, this.dummy.matrix);
      const core = this.coreColor.copy(this.color).lerp(WHITE, p.spin ? 0.1 : 0.55);
      this.bolts.setColorAt(n, core.multiplyScalar(p.owner === 'enemy' ? 2.4 : 3));

      // soft streak behind the head: sells the speed
      const tail = p.spin ? p.radius * 5 : Math.min(speed * 0.085, 4.2) * (p.owner === 'enemy' ? 0.7 : 1) + len;
      const wide = p.spin ? p.radius * 5 : thick * 3.4;
      this.dummy.position.set(p.pos.x - (p.spin ? 0 : Math.cos(angle) * tail * 0.5 - Math.cos(angle) * len * 0.3), 1.15, p.pos.z - (p.spin ? 0 : Math.sin(angle) * tail * 0.5 - Math.sin(angle) * len * 0.3));
      this.dummy.rotation.set(0, p.spin ? 0 : -angle, 0);
      this.dummy.scale.set(tail, 1, wide);
      this.dummy.updateMatrix();
      this.boltGlow.setMatrixAt(n, this.dummy.matrix);
      this.boltGlow.setColorAt(n, this.color.multiplyScalar(p.owner === 'enemy' ? 1.6 : 2));
      n++;
    }
    this.bolts.count = n;
    this.boltGlow.count = n;
    this.bolts.instanceMatrix.needsUpdate = true;
    this.boltGlow.instanceMatrix.needsUpdate = true;
    if (this.bolts.instanceColor) this.bolts.instanceColor.needsUpdate = true;
    if (this.boltGlow.instanceColor) this.boltGlow.instanceColor.needsUpdate = true;
  }

  private updateCoins(world: GameWorld, t: number): void {
    let n = 0;
    let a = 0;
    for (const c of world.pickups) {
      if (c.dead) continue;
      if (c.kind === 'apple') {
        if (a >= MAX_APPLES) continue;
        const pop = Math.min(1, c.age / 0.25);
        const bob = 0.75 + Math.abs(Math.sin(t * 3 + c.id)) * 0.35;
        const pulse = 1 + Math.sin(t * 5 + c.id) * 0.08;
        this.dummy.position.set(c.pos.x, bob, c.pos.z);
        this.dummy.rotation.set(0, t * 1.5 + c.id, 0);
        this.dummy.scale.setScalar(pop * pulse);
        this.dummy.updateMatrix();
        this.apples.setMatrixAt(a, this.dummy.matrix);
        this.appleLeaves.setMatrixAt(a, this.dummy.matrix);
        this.dummy.position.set(c.pos.x, 0.08, c.pos.z);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.setScalar(pop * (1 + Math.sin(t * 5 + c.id) * 0.18));
        this.dummy.updateMatrix();
        this.appleGlow.setMatrixAt(a++, this.dummy.matrix);
        continue;
      }
      if (n >= MAX_PICKUPS) continue;
      const s = Math.min(1, c.age / 0.15) * (c.value > 3 ? 1.5 : 1);
      this.dummy.position.set(c.pos.x, 0.7 + Math.sin(t * 6 + c.id) * 0.12, c.pos.z);
      this.dummy.rotation.set(Math.PI / 2, 0, t * 6 + c.id);
      this.dummy.scale.setScalar(s);
      this.dummy.updateMatrix();
      this.coins.setMatrixAt(n++, this.dummy.matrix);
    }
    this.coins.count = n;
    this.coins.instanceMatrix.needsUpdate = true;
    for (const m of [this.apples, this.appleLeaves, this.appleGlow]) {
      m.count = a;
      m.instanceMatrix.needsUpdate = true;
    }
  }

  // ---------------------------------------------- spawn / hazard warnings
  private updateRings(world: GameWorld, t: number): void {
    let i = 0;
    const use = (x: number, z: number, radius: number, hex: number, k: number): void => {
      const m = this.warnRings[i++];
      if (!m) return;
      m.visible = true;
      m.position.set(x, 0.15, z);
      m.scale.setScalar(Math.max(0.05, radius));
      (m.material as MeshBasicMaterial).color.setHex(hex).multiplyScalar(1 + k * 1.5);
      (m.material as MeshBasicMaterial).opacity = 0.35 + k * 0.65;
    };
    for (const s of world.pendingSpawns) use(s.x, s.z, 0.8 + (1 - s.timer / s.total) * 0.6, 0x7dff6b, 1 - s.timer / s.total);
    for (const h of world.hazards) {
      const k = 1 - h.timer / h.total;
      use(h.x, h.z, h.radius, Math.floor(t * (6 + k * 20)) % 2 ? 0xff2b3a : 0xffd23f, k);
    }
    for (; i < this.warnRings.length; i++) this.warnRings[i]!.visible = false;
  }
}

