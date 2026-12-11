import {
  Box3, BufferGeometry, CanvasTexture, Color, Group, Mesh, MeshStandardMaterial, Object3D, PlaneGeometry, Quaternion,
  SphereGeometry, SRGBColorSpace, Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Particles } from './particles';
import type { CreatureRig, GibPart } from './models';

const PPU = 18; // blood texture pixels per world unit
const rnd = (a: number, b: number): number => a + Math.random() * (b - a);

/** Persistent blood on the floor: one big canvas painted with splats (like Hotline Miami's red floors). */
export class BloodDecals {
  readonly mesh: Mesh;
  private readonly canvas: HTMLCanvasElement;
  private readonly g: CanvasRenderingContext2D;
  private readonly texture: CanvasTexture;
  private dirty = false;

  constructor(private readonly w: number, private readonly h: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = Math.min(4096, Math.ceil(w * PPU));
    this.canvas.height = Math.min(4096, Math.ceil(h * PPU));
    this.g = this.canvas.getContext('2d')!;
    this.texture = new CanvasTexture(this.canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.anisotropy = 4;
    const mat = new MeshStandardMaterial({
      map: this.texture, transparent: true, depthWrite: false, roughness: 0.25, metalness: 0.05, emissiveMap: this.texture, emissive: new Color(0xffffff), emissiveIntensity: 0.55,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    this.mesh = new Mesh(new PlaneGeometry(w, h), mat);
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.position.y = 0.02;
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = 1;
  }

  /** A blood pool with spray streaks. `dir` is the direction of the blow (unit vector). */
  splat(x: number, z: number, size: number, hex: number, dirX = 0, dirZ = 0, streaks = 6): void {
    const g = this.g;
    const cx = (x + this.w / 2) * PPU;
    const cy = (z + this.h / 2) * PPU;
    const base = new Color(hex);
    const col = (k: number, a: number): string => `rgba(${Math.round(base.r * 255 * k)},${Math.round(base.g * 255 * k)},${Math.round(base.b * 255 * k)},${a})`;
    // main pool: irregular blob made of overlapping discs
    const r = size * PPU;
    for (let i = 0; i < 7; i++) {
      const a = rnd(0, Math.PI * 2);
      const d = rnd(0, r * 0.45);
      const rad = r * rnd(0.35, 0.65);
      const grd = g.createRadialGradient(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 0, cx + Math.cos(a) * d, cy + Math.sin(a) * d, rad);
      grd.addColorStop(0, col(rnd(0.8, 1.05), 0.92));
      grd.addColorStop(0.75, col(0.9, 0.85));
      grd.addColorStop(1, col(0.8, 0));
      g.fillStyle = grd;
      g.beginPath();
      g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, rad, 0, Math.PI * 2);
      g.fill();
    }
    // spray streaks and droplets
    const baseAngle = dirX === 0 && dirZ === 0 ? rnd(0, Math.PI * 2) : Math.atan2(dirZ, dirX);
    for (let i = 0; i < streaks; i++) {
      const a = baseAngle + rnd(-0.7, 0.7) + (Math.random() < 0.25 ? Math.PI : 0);
      const len = r * rnd(0.7, 1.6);
      const wid = rnd(1.0, 2.4);
      g.strokeStyle = col(rnd(0.7, 1), 0.88);
      g.lineCap = 'round';
      g.lineWidth = wid;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * r * 0.3, cy + Math.sin(a) * r * 0.3);
      g.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
      g.stroke();
      g.fillStyle = col(rnd(0.7, 1), 0.9);
      g.beginPath();
      g.arc(cx + Math.cos(a) * len, cy + Math.sin(a) * len, wid * 0.9, 0, Math.PI * 2);
      g.fill();
      // satellite drops
      for (let k = 0; k < 2; k++) {
        const d2 = len * rnd(1, 1.5);
        g.beginPath();
        g.arc(cx + Math.cos(a + rnd(-0.2, 0.2)) * d2, cy + Math.sin(a + rnd(-0.2, 0.2)) * d2, rnd(0.8, 2.2), 0, Math.PI * 2);
        g.fill();
      }
    }
    this.dirty = true;
  }

  /** Re-uploads the canvas at most once per frame. */
  flush(): void {
    if (!this.dirty) return;
    this.texture.needsUpdate = true;
    this.dirty = false;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.texture.dispose();
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshStandardMaterial).dispose();
  }
}

interface Gib {
  holder: Group;
  vel: Vector3;
  spin: Vector3;
  rest: number;
  age: number;
  settled: boolean;
  trail: number;
  blood: number | null;
  geos: BufferGeometry[];
}

const WOUND_GEO = new SphereGeometry(0.5, 10, 8);
const tmpBox = new Box3();

/**
 * Tears a creature apart: its parts become flying, bouncing, bleeding chunks that stay on the floor.
 * Each piece is baked into a few merged meshes (one per material) so a field of corpses stays cheap.
 */
export class Gore {
  readonly group = new Group();
  private decals: BloodDecals | null = null;
  private readonly gibs: Gib[] = [];
  private readonly maxGibs = 70;

  constructor(private readonly particles: Particles) {}

  reset(width: number, height: number): void {
    for (const g of this.gibs) this.free(g);
    this.gibs.length = 0;
    this.decals?.dispose();
    this.decals = new BloodDecals(width, height);
    this.group.add(this.decals.mesh);
  }

  /** Paints a blood splat on the floor (no-op before the first level). */
  splat(x: number, z: number, size: number, hex: number, dirX = 0, dirZ = 0, streaks = 6): void {
    this.decals?.splat(x, z, size, hex, dirX, dirZ, streaks);
  }

  /** Blood spray in the air from a wound. */
  spray(x: number, y: number, z: number, dirX: number, dirZ: number, count: number, hex: number, power = 1): void {
    for (let i = 0; i < count; i++) {
      const a = Math.atan2(dirZ, dirX) + rnd(-0.55, 0.55);
      const s = rnd(4, 13) * power;
      this.particles.drop(x, y + rnd(-0.2, 0.3), z, Math.cos(a) * s, rnd(1, 6) * power, Math.sin(a) * s, hex, rnd(0.08, 0.2), rnd(0.5, 1.0));
    }
  }

  /**
   * Rips the creature into pieces. `heavy` (explosions, cannon) scatters everything;
   * a normal kill still takes the head and some limbs off.
   */
  dismember(rig: CreatureRig, x: number, z: number, dirX: number, dirZ: number, heavy: boolean): void {
    const blood = rig.blood;
    const capHex = blood ?? 0xcfae7a;
    for (const m of rig.bodyMaterials) m.emissive.setScalar(0);
    rig.root.updateMatrixWorld(true);

    const flying: GibPart[] = [];
    const attached: GibPart[] = [];
    let torsoSeen = false;
    for (const part of rig.gibs) {
      if (part.kind === 'torso') {
        // Discord's many "torso" segments are all torn off in a heavy kill, otherwise they stay together
        if (heavy && torsoSeen) flying.push(part);
        else attached.push(part);
        torsoSeen = true;
        continue;
      }
      const chance = heavy ? 1 : part.kind === 'head' ? 0.75 : part.kind === 'wing' ? 0.5 : part.kind === 'tail' ? 0.3 : 0.38;
      (Math.random() < chance ? flying : attached).push(part);
    }

    const origin = new Vector3();
    const wounds: Vector3[] = [];
    for (const part of flying) {
      part.obj.getWorldPosition(origin);
      wounds.push(origin.clone());
    }
    // the main piece: torso plus everything still attached, with bloody stumps where parts were torn off
    const main = this.bake(attached, wounds, capHex, blood !== null);
    if (main) {
      this.launch(main, x, z, dirX, dirZ, heavy ? 7 : 2.5, heavy ? 3 : 0.8, blood, true);
    }
    for (const part of flying) {
      const piece = this.bake([part], [part.obj.getWorldPosition(new Vector3())], capHex, blood !== null);
      if (piece) this.launch(piece, x, z, dirX, dirZ, rnd(5, heavy ? 15 : 11), rnd(4, 9), blood, false);
    }

    if (blood !== null) {
      this.splat(x, z, heavy ? 2.1 : 1.5, blood, dirX, dirZ, heavy ? 12 : 7);
      this.spray(x, 1.2, z, dirX, dirZ, heavy ? 34 : 18, blood, heavy ? 1.3 : 1);
      this.spray(x, 1.0, z, -dirX, -dirZ, heavy ? 16 : 8, blood, 0.7);
      for (let i = 0; i < (heavy ? 12 : 5); i++) {
        const a = rnd(0, Math.PI * 2);
        const d = rnd(1, 4.5);
        this.splat(x + Math.cos(a) * d, z + Math.sin(a) * d, rnd(0.15, 0.5), blood, Math.cos(a), Math.sin(a), 2);
      }
    }
  }

  private bake(parts: GibPart[], wounds: Vector3[], capHex: number, bleeds: boolean): Gib | null {
    const byMat = new Map<Mesh['material'], BufferGeometry[]>();
    const add = (mat: Mesh['material'], geo: BufferGeometry): void => {
      const list = byMat.get(mat);
      if (list) list.push(geo);
      else byMat.set(mat, [geo]);
    };
    for (const part of parts) {
      part.obj.updateWorldMatrix(true, true);
      part.obj.traverse((o: Object3D) => {
        const m = o as Mesh;
        if (!m.isMesh || !m.visible || m.userData.outline) return;
        const g = m.geometry.clone();
        g.applyMatrix4(m.matrixWorld);
        add(m.material, g);
      });
    }
    if (byMat.size === 0) return null;
    // bloody stumps where limbs were torn away
    const capMat = new MeshStandardMaterial({ color: capHex, roughness: bleeds ? 0.18 : 0.8, metalness: 0 });
    for (const w of wounds) {
      const g = WOUND_GEO.clone();
      g.scale(0.34, 0.34, 0.34);
      g.translate(w.x, w.y, w.z);
      add(capMat, g);
    }
    // centre the piece on its own bounding box
    const all = [...byMat.values()].flat();
    tmpBox.makeEmpty();
    for (const g of all) {
      g.computeBoundingBox();
      tmpBox.union(g.boundingBox!);
    }
    const c = tmpBox.getCenter(new Vector3());
    const size = tmpBox.getSize(new Vector3());
    const holder = new Group();
    const geos: BufferGeometry[] = [];
    for (const [mat, list] of byMat) {
      const prepared = list.map((g) => (g.index ? g : g.clone()));
      const anyNonIndexed = prepared.some((g) => !g.index);
      const uniform = prepared.map((g) => {
        let r = g;
        if (anyNonIndexed && g.index) r = g.toNonIndexed();
        for (const name of Object.keys(r.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') r.deleteAttribute(name);
        if (!r.attributes.uv) r.setAttribute('uv', r.attributes.position!.clone());
        return r;
      });
      const merged = mergeGeometries(uniform);
      if (!merged) continue;
      merged.translate(-c.x, -c.y, -c.z);
      geos.push(merged);
      const mesh = new Mesh(merged, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      holder.add(mesh);
    }
    holder.position.copy(c);
    this.group.add(holder);
    const rest = Math.max(0.12, Math.min(size.x, size.y, size.z) * 0.45);
    return { holder, vel: new Vector3(), spin: new Vector3(), rest, age: 0, settled: false, trail: 0, blood: bleeds ? capHex : null, geos };
  }

  private launch(g: Gib, x: number, z: number, dirX: number, dirZ: number, speed: number, up: number, _blood: number | null, torso: boolean): void {
    const a = Math.atan2(dirZ, dirX) + rnd(-0.9, 0.9);
    const s = torso ? speed : speed * rnd(0.6, 1.1);
    g.vel.set(Math.cos(a) * s, up * rnd(0.7, 1.2), Math.sin(a) * s);
    g.spin.set(rnd(-12, 12), rnd(-12, 12), rnd(-12, 12)).multiplyScalar(torso ? 0.35 : 1);
    if (torso) g.spin.set(rnd(-3, 3), rnd(-2, 2), rnd(-6, 6));
    void x; void z;
    this.gibs.push(g);
    while (this.gibs.length > this.maxGibs) this.free(this.gibs.shift()!);
  }

  private free(g: Gib): void {
    g.holder.removeFromParent();
    for (const geo of g.geos) geo.dispose();
  }

  update(dt: number): void {
    this.decals?.flush();
    const q = new Quaternion();
    const axis = new Vector3();
    for (const g of this.gibs) {
      if (g.settled) continue;
      g.age += dt;
      g.vel.y -= 26 * dt;
      const p = g.holder.position;
      p.addScaledVector(g.vel, dt);
      if (g.blood !== null && g.age < 0.9 && !g.settled) {
        g.trail -= dt;
        if (g.trail <= 0) {
          g.trail = 0.04;
          this.particles.drop(p.x, p.y, p.z, rnd(-1, 1), rnd(0, 2), rnd(-1, 1), g.blood, rnd(0.07, 0.14), 0.5);
        }
      }
      if (p.y < g.rest) {
        p.y = g.rest;
        if (g.vel.y < -3) {
          // bounce and leave a smear
          if (g.blood !== null) this.decals?.splat(p.x, p.z, rnd(0.25, 0.6), g.blood, g.vel.x, g.vel.z, 3);
          g.vel.y *= -0.32;
        } else g.vel.y = 0;
        g.vel.x *= 0.6;
        g.vel.z *= 0.6;
        g.spin.multiplyScalar(0.5);
        if (Math.hypot(g.vel.x, g.vel.z) < 0.4 && Math.abs(g.vel.y) < 0.5) {
          g.settled = true;
          // a final pool under the piece
          if (g.blood !== null) this.decals?.splat(p.x, p.z, rnd(0.5, 1.0), g.blood, 0, 0, 2);
          for (const c of g.holder.children) (c as Mesh).castShadow = false;
        }
      }
      axis.set(g.spin.x, g.spin.y, g.spin.z);
      const ang = axis.length() * dt;
      if (ang > 0) {
        axis.normalize();
        q.setFromAxisAngle(axis, ang);
        g.holder.quaternion.premultiply(q);
      }
    }
  }
}
