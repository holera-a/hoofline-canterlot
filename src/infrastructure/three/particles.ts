import {
  AdditiveBlending, NormalBlending, BoxGeometry, Color, InstancedMesh, Mesh, MeshBasicMaterial, RingGeometry, DoubleSide,
} from 'three';
import type { Scene } from 'three';

/**
 * Pooled particles: one InstancedMesh (= ONE draw call) holds thousands of
 * tiny cubes. Dead particles are recycled in a ring buffer ("object pool"),
 * so nothing is allocated while playing.
 */
class Pool {
  readonly mesh: InstancedMesh;
  private readonly pos: Float32Array;
  private readonly vel: Float32Array;
  private readonly life: Float32Array;
  private readonly maxLife: Float32Array;
  private readonly size: Float32Array;
  private readonly gravity: Float32Array;
  private readonly drag: Float32Array;
  private readonly color: Float32Array;
  private cursor = 0;

  constructor(private readonly capacity: number, additive: boolean) {
    const mat = new MeshBasicMaterial({
      toneMapped: false, transparent: additive, depthWrite: !additive,
      blending: additive ? AdditiveBlending : NormalBlending,
    });
    this.mesh = new InstancedMesh(new BoxGeometry(1, 1, 1), mat, capacity);
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(35048); // DynamicDrawUsage
    this.pos = new Float32Array(capacity * 3);
    this.vel = new Float32Array(capacity * 3);
    this.life = new Float32Array(capacity);
    this.maxLife = new Float32Array(capacity).fill(1);
    this.size = new Float32Array(capacity);
    this.gravity = new Float32Array(capacity);
    this.drag = new Float32Array(capacity);
    this.color = new Float32Array(capacity * 3);
    this.mesh.setColorAt(0, new Color(1, 1, 1)); // allocates instanceColor
    const m = this.mesh.instanceMatrix.array as Float32Array;
    for (let i = 0; i < capacity; i++) {
      m[i * 16] = m[i * 16 + 5] = m[i * 16 + 10] = 0;
      m[i * 16 + 15] = 1;
    }
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, hex: number, size: number, life: number, gravity: number, drag: number, glow: number): void {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.capacity;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.life[i] = life; this.maxLife[i] = life; this.size[i] = size;
    this.gravity[i] = gravity; this.drag[i] = drag;
    const c = TMP.setHex(hex);
    this.color[i * 3] = c.r * glow; this.color[i * 3 + 1] = c.g * glow; this.color[i * 3 + 2] = c.b * glow;
  }

  update(dt: number): void {
    const m = this.mesh.instanceMatrix.array as Float32Array;
    const col = this.mesh.instanceColor!.array as Float32Array;
    for (let i = 0; i < this.capacity; i++) {
      const o = i * 16;
      if (this.life[i]! <= 0) {
        m[o] = m[o + 5] = m[o + 10] = 0;
        continue;
      }
      this.life[i]! -= dt;
      const damp = Math.exp(-this.drag[i]! * dt);
      this.vel[i * 3]! *= damp;
      this.vel[i * 3 + 1]! = this.vel[i * 3 + 1]! * damp - this.gravity[i]! * dt;
      this.vel[i * 3 + 2]! *= damp;
      let y = this.pos[i * 3 + 1]! + this.vel[i * 3 + 1]! * dt;
      if (y < 0.05 && this.gravity[i]! > 0) {
        y = 0.05;
        this.vel[i * 3 + 1] = -this.vel[i * 3 + 1]! * 0.35;
      }
      this.pos[i * 3] = this.pos[i * 3]! + this.vel[i * 3]! * dt;
      this.pos[i * 3 + 1] = y;
      this.pos[i * 3 + 2] = this.pos[i * 3 + 2]! + this.vel[i * 3 + 2]! * dt;
      const t = Math.max(0, this.life[i]! / this.maxLife[i]!);
      const s = this.size[i]! * (0.25 + 0.75 * t);
      m[o] = m[o + 5] = m[o + 10] = s;
      m[o + 12] = this.pos[i * 3]!;
      m[o + 13] = y;
      m[o + 14] = this.pos[i * 3 + 2]!;
      col[i * 3] = this.color[i * 3]!;
      col[i * 3 + 1] = this.color[i * 3 + 1]!;
      col[i * 3 + 2] = this.color[i * 3 + 2]!;
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
}

const TMP = new Color();

interface Ring {
  mesh: Mesh;
  life: number;
  max: number;
  radius: number;
}

/** All particle effects: glowing sparks, solid debris/confetti, and expanding shock rings. */
export class Particles {
  private readonly glow = new Pool(3200, true);
  private readonly solid = new Pool(1800, false);
  private readonly rings: Ring[] = [];
  private ringCursor = 0;

  constructor(scene: Scene) {
    scene.add(this.glow.mesh, this.solid.mesh);
    const geo = new RingGeometry(0.88, 1, 40);
    geo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 24; i++) {
      const mat = new MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: DoubleSide, blending: AdditiveBlending });
      const mesh = new Mesh(geo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.rings.push({ mesh, life: 0, max: 1, radius: 1 });
    }
  }

  /** Bright additive spark. */
  spark(x: number, y: number, z: number, vx: number, vy: number, vz: number, hex: number, size = 0.18, life = 0.5, gravity = 6): void {
    this.glow.emit(x, y, z, vx, vy, vz, hex, size, life, gravity, 1.5, 2.2);
  }

  /** Solid debris / confetti piece. */
  chunk(x: number, y: number, z: number, vx: number, vy: number, vz: number, hex: number, size = 0.22, life = 1, gravity = 18): void {
    this.solid.emit(x, y, z, vx, vy, vz, hex, size, life, gravity, 1.2, 1);
  }

  /** A drop of blood: solid, heavy, falls fast. */
  drop(x: number, y: number, z: number, vx: number, vy: number, vz: number, hex: number, size = 0.14, life = 0.8): void {
    this.solid.emit(x, y, z, vx, vy, vz, hex, size, life, 26, 0.6, 0.9);
  }

  /** Burst of sparks in all directions. */
  burst(x: number, y: number, z: number, count: number, hex: number, speed: number, size = 0.18, life = 0.5, up = 3): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random() * 0.9);
      this.spark(x, y, z, Math.cos(a) * s, up + Math.random() * up, Math.sin(a) * s, hex, size, life * (0.6 + Math.random() * 0.6));
    }
  }

  /** Expanding flat ring on the floor (shockwaves, telegraphs, pickups). */
  ring(x: number, z: number, radius: number, hex: number, life = 0.45, y = 0.12): void {
    const r = this.rings[this.ringCursor]!;
    this.ringCursor = (this.ringCursor + 1) % this.rings.length;
    r.life = r.max = life;
    r.radius = radius;
    r.mesh.visible = true;
    r.mesh.position.set(x, y, z);
    const mat = r.mesh.material as MeshBasicMaterial;
    mat.color.setHex(hex).multiplyScalar(1.8);
  }

  update(dt: number): void {
    this.glow.update(dt);
    this.solid.update(dt);
    for (const r of this.rings) {
      if (!r.mesh.visible) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.mesh.visible = false;
        continue;
      }
      const t = 1 - r.life / r.max;
      const eased = 1 - (1 - t) * (1 - t);
      r.mesh.scale.setScalar(Math.max(0.01, r.radius * eased));
      (r.mesh.material as MeshBasicMaterial).opacity = 1 - t;
    }
  }
}
