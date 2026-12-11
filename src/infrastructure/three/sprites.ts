import {
  AdditiveBlending, NormalBlending, CanvasTexture, Color, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace,
} from 'three';
import type { Scene, Texture } from 'three';

/**
 * Flat, camera-facing-ish quads lying just above the floor: muzzle flashes, hit flashes,
 * fireballs and smoke. The camera looks almost straight down, so a horizontal quad reads as a billboard.
 * Textures are drawn once on a canvas (no image files).
 */
export type FlashKind = 'star' | 'round' | 'jet';

function canvasTex(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, w = size): Texture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = size;
  const g = c.getContext('2d')!;
  draw(g, size);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

function makeTextures(): Record<FlashKind | 'tracer' | 'smoke', Texture> {
  const star = canvasTex(128, (g, s) => {
    const c = s / 2;
    g.translate(c, c);
    const core = g.createRadialGradient(0, 0, 0, 0, 0, c);
    core.addColorStop(0, 'rgba(255,255,255,1)');
    core.addColorStop(0.18, 'rgba(255,255,255,0.85)');
    core.addColorStop(0.5, 'rgba(255,255,255,0.18)');
    core.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = core;
    g.fillRect(-c, -c, s, s);
    // spiky rays, irregular like a real muzzle flash
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2 + (i % 2) * 0.1;
      const len = c * (0.55 + ((i * 37) % 10) / 22);
      g.save();
      g.rotate(a);
      const gr = g.createLinearGradient(0, 0, len, 0);
      gr.addColorStop(0, 'rgba(255,255,255,0.95)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(0, -4);
      g.lineTo(len, 0);
      g.lineTo(0, 4);
      g.fill();
      g.restore();
    }
  });
  const round = canvasTex(128, (g, s) => {
    const c = s / 2;
    const gr = g.createRadialGradient(c, c, 0, c, c, c);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.35, 'rgba(255,255,255,0.55)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, s, s);
  });
  // jet: bright at the left (muzzle), tapering to a point on the right
  const jet = canvasTex(64, (g, s) => {
    const w = s * 2;
    const gr = g.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.35, 'rgba(255,255,255,0.7)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(0, s * 0.18);
    g.quadraticCurveTo(w * 0.45, s * 0.02, w, s * 0.5);
    g.quadraticCurveTo(w * 0.45, s * 0.98, 0, s * 0.82);
    g.closePath();
    g.fill();
  }, 128);
  // tracer: faint at the left (tail), hot at the right (head)
  const tracer = canvasTex(32, (g, s) => {
    const w = s * 8;
    const gr = g.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, 'rgba(255,255,255,0)');
    gr.addColorStop(0.75, 'rgba(255,255,255,0.55)');
    gr.addColorStop(1, 'rgba(255,255,255,1)');
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(0, s * 0.5);
    g.lineTo(w * 0.8, s * 0.12);
    g.quadraticCurveTo(w, s * 0.1, w, s * 0.5);
    g.quadraticCurveTo(w, s * 0.9, w * 0.8, s * 0.88);
    g.closePath();
    g.fill();
  }, 256);
  const smoke = canvasTex(128, (g, s) => {
    const c = s / 2;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const d = i === 0 ? 0 : c * 0.32;
      const x = c + Math.cos(a * 1.7) * d;
      const y = c + Math.sin(a * 1.3) * d;
      const gr = g.createRadialGradient(x, y, 0, x, y, c * 0.55);
      gr.addColorStop(0, 'rgba(255,255,255,0.5)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, s, s);
    }
  });
  return { star, round, jet, tracer, smoke };
}

interface Item {
  mesh: Mesh;
  life: number;
  max: number;
  size0: number;
  size1: number;
  aspect: number;
  alpha: number;
  vx: number;
  vz: number;
  spin: number;
}

function makePool(scene: Scene, count: number, tex: Texture, additive: boolean, anchorLeft = false): Item[] {
  const geo = new PlaneGeometry(1, 1);
  geo.rotateX(-Math.PI / 2);
  if (anchorLeft) geo.translate(0.5, 0, 0);
  const items: Item[] = [];
  for (let i = 0; i < count; i++) {
    const mat = new MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, blending: additive ? AdditiveBlending : NormalBlending });
    const mesh = new Mesh(geo, mat);
    mesh.visible = false;
    mesh.renderOrder = additive ? 6 : 5;
    scene.add(mesh);
    items.push({ mesh, life: 0, max: 1, size0: 1, size1: 1, aspect: 1, alpha: 1, vx: 0, vz: 0, spin: 0 });
  }
  return items;
}

export class Sprites {
  private readonly tex = makeTextures();
  private readonly pools: Record<FlashKind, Item[]>;
  private readonly smokes: Item[];
  private readonly cursor: Record<string, number> = { star: 0, round: 0, jet: 0, smoke: 0 };

  /** Streak texture (hot head on the right) for the bolt glow in EntityViews. */
  get tracerTexture(): Texture {
    return this.tex.tracer;
  }
  private readonly col = new Color();

  constructor(scene: Scene) {
    this.pools = {
      star: makePool(scene, 14, this.tex.star, true),
      round: makePool(scene, 30, this.tex.round, true),
      jet: makePool(scene, 14, this.tex.jet, true, true),
    };
    this.smokes = makePool(scene, 56, this.tex.smoke, false);
  }

  private take(list: Item[], key: string): Item {
    const i = this.cursor[key]!;
    this.cursor[key] = (i + 1) % list.length;
    return list[i]!;
  }

  /** Additive flash. `angle` orients jets/tracers (direction of travel); `size` is the length for jets. */
  flash(kind: FlashKind, x: number, y: number, z: number, angle: number, size0: number, size1: number, hex: number, life: number, intensity = 1.6): void {
    const it = this.take(this.pools[kind], kind);
    this.place(it, x, y, z, angle, size0, size1, life);
    (it.mesh.material as MeshBasicMaterial).color.setHex(hex).multiplyScalar(intensity);
    it.alpha = 1;
    it.aspect = kind === 'jet' ? 0.55 : 1;
    it.spin = kind === 'star' ? (Math.random() - 0.5) * 3 : 0;
  }

  /** Soft smoke puff that drifts, grows and fades. */
  smoke(x: number, y: number, z: number, vx: number, vz: number, size0: number, size1: number, life: number, shade = 0.55, alpha = 0.5): void {
    const it = this.take(this.smokes, 'smoke');
    this.place(it, x, y, z, Math.random() * 6.28, size0, size1, life);
    (it.mesh.material as MeshBasicMaterial).color.setScalar(shade);
    it.alpha = alpha;
    it.aspect = 1;
    it.vx = vx;
    it.vz = vz;
    it.spin = (Math.random() - 0.5) * 0.8;
  }

  private place(it: Item, x: number, y: number, z: number, angle: number, s0: number, s1: number, life: number): void {
    it.life = it.max = life;
    it.size0 = s0;
    it.size1 = s1;
    it.vx = it.vz = 0;
    it.mesh.visible = true;
    it.mesh.position.set(x, y, z);
    it.mesh.rotation.y = -angle;
    this.col.set(0xffffff);
  }

  private step(list: Item[], dt: number, fade: (t: number) => number): void {
    for (const it of list) {
      if (!it.mesh.visible) continue;
      it.life -= dt;
      if (it.life <= 0) {
        it.mesh.visible = false;
        continue;
      }
      const t = 1 - it.life / it.max;
      const s = it.size0 + (it.size1 - it.size0) * (1 - (1 - t) * (1 - t));
      it.mesh.scale.set(s, 1, s * it.aspect);
      it.mesh.position.x += it.vx * dt;
      it.mesh.position.z += it.vz * dt;
      it.vx *= 1 - dt * 1.6;
      it.vz *= 1 - dt * 1.6;
      it.mesh.rotation.y += it.spin * dt;
      (it.mesh.material as MeshBasicMaterial).opacity = fade(t) * it.alpha;
    }
  }

  update(dt: number): void {
    const hot = (t: number): number => (t < 0.15 ? 1 : 1 - (t - 0.15) / 0.85);
    this.step(this.pools.star, dt, hot);
    this.step(this.pools.round, dt, (t) => 1 - t * t);
    this.step(this.pools.jet, dt, hot);
    this.step(this.smokes, dt, (t) => (t < 0.12 ? t / 0.12 : 1 - (t - 0.12) / 0.88));
  }
}
