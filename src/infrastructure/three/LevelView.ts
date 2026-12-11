import {
  BoxGeometry, BufferGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, EdgesGeometry, Group, LineBasicMaterial,
  LineSegments, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, RepeatWrapping, SRGBColorSpace, TorusGeometry,
  DoubleSide, AdditiveBlending,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GameWorld } from '../../application/GameWorld';
import type { FloorTheme } from '../../domain/content/floors';
import type { Box } from '../../domain/math/geometry';
import type { Level, Prop } from '../../domain/world/Level';
import { glowMaterial } from './models';

const WALL_HEIGHT = 3.4;

function boxGeometry(b: Box, height: number, y0 = 0): BoxGeometry {
  const g = new BoxGeometry(b.maxX - b.minX, height, b.maxZ - b.minZ);
  g.translate((b.minX + b.maxX) / 2, y0 + height / 2, (b.minZ + b.maxZ) / 2);
  return g;
}

/** Procedural carpet texture: diamond checker with thin neon grid lines. */
function carpetTexture(theme: FloorTheme): CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d')!;
  g.fillStyle = theme.carpetA;
  g.fillRect(0, 0, size, size);
  g.fillStyle = theme.carpetB;
  const half = size / 2;
  g.fillRect(0, 0, half, half);
  g.fillRect(half, half, half, half);
  // diamond pattern
  g.strokeStyle = 'rgba(255,255,255,0.05)';
  g.lineWidth = 2;
  for (let i = -size; i < size * 2; i += 32) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i + size, size); g.stroke();
    g.beginPath(); g.moveTo(i, size); g.lineTo(i + size, 0); g.stroke();
  }
  // neon grid lines on the tile border
  const neon = `#${theme.neonA.toString(16).padStart(6, '0')}`;
  g.strokeStyle = neon;
  g.globalAlpha = 0.28;
  g.lineWidth = 2;
  g.strokeRect(1, 1, size - 2, size - 2);
  g.globalAlpha = 1;
  // noise
  const img = g.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 10;
    img.data[i] = Math.max(0, Math.min(255, img.data[i]! + n));
    img.data[i + 1] = Math.max(0, Math.min(255, img.data[i + 1]! + n));
    img.data[i + 2] = Math.max(0, Math.min(255, img.data[i + 2]! + n));
  }
  g.putImageData(img, 0, 0);
  const tex = new CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Everything static about one level, plus the few things that react to the world (doors, elevator, pads). */
export class LevelView {
  readonly group = new Group();
  private readonly doorMeshes = new Map<number, Mesh>();
  private readonly doorOpenedAt = new Map<number, number>();
  private readonly elevatorRing: Mesh;
  private readonly elevatorBeam: Mesh;
  private readonly elevatorMat: MeshBasicMaterial;
  private readonly padMeshes: Mesh[] = [];
  private readonly checkpointRing: Mesh;
  private readonly disposables: Array<{ dispose(): void }> = [];

  constructor(readonly level: Level, readonly theme: FloorTheme, world: GameWorld) {
    this.buildFloor(level, theme);
    this.buildWalls(level, theme);
    this.buildProps(level, theme);
    this.buildDoors(level, theme);

    // ---- elevator ----
    const e = level.elevator;
    const base = new Mesh(new CylinderGeometry(2.3, 2.5, 0.2, 28), new MeshLambertMaterial({ color: 0x2a2036 }));
    base.position.set(e.x, 0.1, e.z);
    this.elevatorMat = glowMaterial(0xffd23f, 1.6);
    this.elevatorRing = new Mesh(new TorusGeometry(2.3, 0.1, 6, 40), this.elevatorMat);
    this.elevatorRing.rotation.x = Math.PI / 2;
    this.elevatorRing.position.set(e.x, 0.25, e.z);
    const beamMat = new MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.18, side: DoubleSide, depthWrite: false, blending: AdditiveBlending, toneMapped: false });
    this.elevatorBeam = new Mesh(new CylinderGeometry(2.1, 2.1, 7, 24, 1, true), beamMat);
    this.elevatorBeam.position.set(e.x, 3.5, e.z);
    this.group.add(base, this.elevatorRing, this.elevatorBeam);

    // ---- checkpoint marker ----
    this.checkpointRing = new Mesh(new TorusGeometry(1.2, 0.06, 5, 30), glowMaterial(0x7dff6b, 1.4));
    this.checkpointRing.rotation.x = Math.PI / 2;
    this.checkpointRing.position.set(world.checkpoint.x, 0.2, world.checkpoint.z);
    this.checkpointRing.visible = false;
    this.group.add(this.checkpointRing);

    this.buildPads(world);
    this.group.traverse((o) => {
      if (o instanceof Mesh) this.disposables.push(o.geometry as BufferGeometry);
    });
  }

  private buildFloor(level: Level, theme: FloorTheme): void {
    const w = level.width + 4;
    const h = level.height + 4;
    const tex = carpetTexture(theme);
    tex.repeat.set(w / 8, h / 8);
    const floor = new Mesh(new PlaneGeometry(w, h), new MeshLambertMaterial({ map: tex }));
    floor.rotation.x = -Math.PI / 2;
    this.group.add(floor);
    // a huge dark plane so nothing but the building is visible
    const void_ = new Mesh(new PlaneGeometry(400, 400), new MeshBasicMaterial({ color: theme.background }));
    void_.rotation.x = -Math.PI / 2;
    void_.position.y = -0.05;
    this.group.add(void_);
  }

  private buildWalls(level: Level, theme: FloorTheme): void {
    const walls = level.props.filter((p) => p.kind === 'wall');
    const wallGeos = walls.map((p) => boxGeometry(p.box, WALL_HEIGHT));
    const merged = mergeGeometries(wallGeos)!;
    this.group.add(new Mesh(merged, new MeshLambertMaterial({ color: 0x3b2470, emissive: new Color(0x120a28) })));

    // glowing neon strip along the top of every wall
    const capGeos = walls.map((p) => {
      const b = p.box;
      const w = b.maxX - b.minX;
      const d = b.maxZ - b.minZ;
      const alongX = w >= d;
      // a thin glowing line down the middle of the wall top, not a solid slab
      const g = new BoxGeometry(alongX ? w : 0.2, 0.14, alongX ? 0.2 : d);
      g.translate((b.minX + b.maxX) / 2, WALL_HEIGHT + 0.07, (b.minZ + b.maxZ) / 2);
      return g;
    });
    this.group.add(new Mesh(mergeGeometries(capGeos)!, glowMaterial(theme.neonA, 1.25)));
    // thin edge lines at the foot make walls pop
    const edges = new LineSegments(new EdgesGeometry(merged, 30), new LineBasicMaterial({ color: new Color(theme.neonB).multiplyScalar(1.4), toneMapped: false }));
    this.group.add(edges);
  }

  private buildProps(level: Level, theme: FloorTheme): void {
    const dark = new MeshLambertMaterial({ color: 0x2b1646 });
    const felt = new MeshLambertMaterial({ color: 0x0f6b45 });
    let n = 0;
    for (const p of level.props) {
      if (p.kind === 'wall') continue;
      n++;
      this.group.add(this.buildProp(p, theme, n % 2 === 0 ? theme.neonA : theme.neonB, dark, felt));
    }
  }

  private buildProp(p: Prop, theme: FloorTheme, accent: number, dark: MeshLambertMaterial, felt: MeshLambertMaterial): Group {
    const g = new Group();
    const b = p.box;
    const w = b.maxX - b.minX;
    const d = b.maxZ - b.minZ;
    const cx = (b.minX + b.maxX) / 2;
    const cz = (b.minZ + b.maxZ) / 2;
    g.position.set(cx, 0, cz);

    if (p.kind === 'machine') {
      const body = new Mesh(new BoxGeometry(w, 2.5, d), dark);
      body.position.y = 1.25;
      const top = new Mesh(new BoxGeometry(w + 0.05, 0.18, d + 0.05), new MeshLambertMaterial({ color: new Color(accent).multiplyScalar(0.35) }));
      top.position.y = 2.55;
      const rim = new Mesh(new BoxGeometry(w * 0.7, 0.06, 0.16), glowMaterial(accent, 1.4));
      rim.position.y = 2.68;
      g.add(rim);
      g.add(body, top);
      // screens on both long faces
      const alongX = w >= d;
      for (const s of [1, -1]) {
        const screen = new Mesh(new BoxGeometry(alongX ? w * 0.8 : 0.06, 0.9, alongX ? 0.06 : d * 0.8), glowMaterial(theme.neonB, 1.3));
        screen.position.set(alongX ? 0 : (w / 2 + 0.02) * s, 1.7, alongX ? (d / 2 + 0.02) * s : 0);
        const reels = new Mesh(new BoxGeometry(alongX ? w * 0.6 : 0.07, 0.4, alongX ? 0.07 : d * 0.6), glowMaterial(0xffffff, 1.5));
        reels.position.copy(screen.position);
        g.add(screen, reels);
      }
    } else if (p.kind === 'table') {
      const r = w / 2;
      const base = new Mesh(new CylinderGeometry(r * 0.35, r * 0.45, 0.9, 12), dark);
      base.position.y = 0.45;
      const top = new Mesh(new CylinderGeometry(r, r, 0.18, 24), felt);
      top.position.y = 1.0;
      const ring = new Mesh(new TorusGeometry(r, 0.07, 6, 36), glowMaterial(accent, 1.7));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 1.1;
      g.add(base, top, ring);
    } else {
      const r = w / 2;
      const col = new Mesh(new CylinderGeometry(r, r * 1.1, WALL_HEIGHT, 12), dark);
      col.position.y = WALL_HEIGHT / 2;
      const ring = new Mesh(new TorusGeometry(r * 1.05, 0.08, 6, 24), glowMaterial(accent, 1.7));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = WALL_HEIGHT - 0.15;
      const ring2 = ring.clone();
      ring2.position.y = 0.4;
      g.add(col, ring, ring2);
    }
    return g;
  }

  private buildDoors(level: Level, theme: FloorTheme): void {
    for (const door of level.doors) {
      if (!door.vip) continue;
      const b = door.box;
      const mat = new MeshBasicMaterial({ color: new Color(theme.neonA).multiplyScalar(1.5), transparent: true, opacity: 0.55, toneMapped: false, depthWrite: false });
      const mesh = new Mesh(new BoxGeometry(b.maxX - b.minX, WALL_HEIGHT - 0.2, b.maxZ - b.minZ), mat);
      mesh.position.set((b.minX + b.maxX) / 2, (WALL_HEIGHT - 0.2) / 2, (b.minZ + b.maxZ) / 2);
      // a "lock" diamond in the middle
      const lock = new Mesh(new ConeGeometry(0.6, 1.2, 4), glowMaterial(0xffd23f, 2));
      lock.position.y = 0.2;
      mesh.add(lock);
      this.group.add(mesh);
      this.doorMeshes.set(door.id, mesh);
    }
  }

  private buildPads(world: GameWorld): void {
    for (const pad of world.pads) {
      const color = pad.color === 'red' ? 0xff2b3a : pad.color === 'green' ? 0x2bff6a : 0x8a8aff;
      const disc = new Mesh(
        new CylinderGeometry(pad.radius, pad.radius, 0.12, 40),
        new MeshBasicMaterial({ color: new Color(pad.color === 'black' ? 0x1a1a2a : color).multiplyScalar(pad.color === 'black' ? 1 : 0.55), toneMapped: false }),
      );
      disc.position.set(pad.x, 0.07, pad.z);
      const ring = new Mesh(new TorusGeometry(pad.radius, 0.12, 6, 48), glowMaterial(color, 1.8));
      ring.rotation.x = Math.PI / 2;
      ring.position.set(pad.x, 0.15, pad.z);
      disc.userData.ring = ring;
      disc.userData.color = color;
      this.group.add(disc, ring);
      this.padMeshes.push(disc);
    }
  }

  /** Per-frame updates of the few dynamic parts. `now` is the scene clock in seconds. */
  update(world: GameWorld, now: number): void {
    // VIP doors fade out when opened
    for (const door of this.level.doors) {
      const mesh = this.doorMeshes.get(door.id);
      if (!mesh) continue;
      if (door.open) {
        if (!this.doorOpenedAt.has(door.id)) this.doorOpenedAt.set(door.id, now);
        const t = Math.min(1, (now - this.doorOpenedAt.get(door.id)!) / 0.5);
        mesh.scale.y = 1 - t;
        mesh.position.y = ((WALL_HEIGHT - 0.2) / 2) * (1 - t);
        mesh.visible = t < 1;
      } else {
        (mesh.material as MeshBasicMaterial).opacity = 0.4 + Math.sin(now * 3 + door.id) * 0.12;
      }
    }

    // elevator: dim and locked until the level is cleared, then golden and pulsing
    const open = world.portalOpen;
    this.elevatorBeam.visible = open;
    this.elevatorMat.color.setHex(open ? 0xffd23f : 0x54486b).multiplyScalar(open ? 1.6 + Math.sin(now * 5) * 0.5 : 0.8);
    this.elevatorRing.scale.setScalar(open ? 1 + Math.sin(now * 5) * 0.03 : 1);
    this.elevatorBeam.rotation.y = now * 0.6;

    this.checkpointRing.visible = world.checkpoint.x !== this.level.spawn.x || world.checkpoint.z !== this.level.spawn.z;
    this.checkpointRing.position.set(world.checkpoint.x, 0.2, world.checkpoint.z);

    // roulette pads pulse; the winner flashes after the ball lands
    world.pads.forEach((pad, i) => {
      const disc = this.padMeshes[i];
      if (!disc) return;
      const ring = disc.userData.ring as Mesh;
      const winner = world.padWinner === pad.color;
      const loser = world.padWinner !== null && !winner;
      const pulse = 1.2 + Math.sin(now * (world.padWinner ? 14 : 4)) * 0.5;
      (ring.material as MeshBasicMaterial).color.setHex(loser ? 0xff3010 : (disc.userData.color as number)).multiplyScalar(winner ? 3 : loser ? 1.5 : pulse);
    });
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
    this.group.removeFromParent();
  }
}
