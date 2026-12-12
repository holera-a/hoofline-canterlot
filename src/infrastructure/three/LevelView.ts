import {
  AdditiveBlending, BoxGeometry, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, Group, InstancedMesh, Matrix4,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, SphereGeometry, SRGBColorSpace, TorusGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GameWorld } from '../../application/GameWorld';
import type { FloorTheme } from '../../domain/content/floors';
import type { Box } from '../../domain/math/geometry';
import type { Door, Level, Prop } from '../../domain/world/Level';
import { clutterLevel } from '../../domain/content/story';
import { glowMaterial, std } from './models';
import { FLOOR_SURFACE, TILE, floorTexture, glowTexture, labelTexture, wallTexture, barkTexture } from './textures';

const WALL_HEIGHT = 3.4;
const wood = (): MeshStandardMaterial => std(0x2c1a10, 0.5, 0.05);
const brass = (): MeshStandardMaterial => std(0xc79a3a, 0.28, 0.9);

/** Scales box UVs so textures keep a constant size in world units, and splits sides from top. */
function wallGeometries(b: Box, height: number): { sides: BufferGeometry; top: BufferGeometry } {
  const w = b.maxX - b.minX;
  const d = b.maxZ - b.minZ;
  const g = new BoxGeometry(w, height, d);
  const uv = g.attributes.uv!;
  const lens = [d, d, w, w, w, d]; // +x -x +y -y +z -z : horizontal extent (top uses w,d)
  for (let f = 0; f < 6; f++) {
    for (let v = 0; v < 4; v++) {
      const i = f * 4 + v;
      if (f === 2 || f === 3) uv.setXY(i, uv.getX(i) * (w / TILE), uv.getY(i) * (d / TILE));
      else uv.setXY(i, uv.getX(i) * (lens[f]! / TILE), uv.getY(i) * (height / TILE));
    }
  }
  g.translate((b.minX + b.maxX) / 2, height / 2, (b.minZ + b.maxZ) / 2);
  const idx = Array.from(g.index!.array);
  const pick = (faces: number[]): BufferGeometry => {
    const out = new BufferGeometry();
    out.setAttribute('position', g.attributes.position!);
    out.setAttribute('normal', g.attributes.normal!);
    out.setAttribute('uv', g.attributes.uv!);
    out.setIndex(faces.flatMap((f) => idx.slice(f * 6, f * 6 + 6)));
    return out;
  };
  return { sides: pick([0, 1, 4, 5]), top: pick([2]) };
}

let slotScreen: CanvasTexture[] | null = null;
/** Three painted slot-machine screens (cherries / sevens / bars) used as emissive maps. */
function slotScreens(): CanvasTexture[] {
  if (slotScreen) return slotScreen;
  slotScreen = [0, 1, 2].map((variant) => {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 128;
    const g = c.getContext('2d')!;
    g.fillStyle = '#0d0a1a';
    g.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 3; i++) {
      g.fillStyle = '#f6f1e4';
      g.fillRect(14 + i * 80, 14, 68, 100);
      g.font = 'bold 54px Oswald, Impact, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const sym = [['7', '7', '7'], ['BAR', '7', 'BAR'], ['7', 'BAR', '7']][variant]![i]!;
      g.fillStyle = sym === '7' ? '#d11a2a' : '#1a1a1a';
      g.font = `bold ${sym === '7' ? 66 : 34}px Oswald, Impact, sans-serif`;
      g.fillText(sym, 48 + i * 80, 66);
    }
    g.fillStyle = 'rgba(0,0,0,0.12)';
    for (let y = 0; y < 128; y += 4) g.fillRect(0, y, 256, 1);
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    return t;
  });
  return slotScreen;
}

/** Everything static about one level, plus the few things that react to the world (doors, elevator, pads). */
export class LevelView {
  readonly group = new Group();
  private readonly doors = new Map<number, { leaves: Group[]; openedAt: number | null }>();
  private readonly swings = new Map<number, { pivot: Group; rest: number }>();
  private readonly elevatorRing: Mesh;
  private readonly elevatorLamp: MeshBasicMaterial;
  private readonly elevatorBeam: Mesh;
  private readonly padMeshes: { disc: Mesh; mat: MeshStandardMaterial; color: number }[] = [];
  private readonly checkpointRing: Mesh;
  private readonly disposables: Array<{ dispose(): void }> = [];
  private readonly floorMats = new Map<string, MeshStandardMaterial>();
  /** Pillars that Discord can throw around, with their glide animation state. */
  private readonly movers: Array<{ prop: Prop; group: Group; fx: number; fz: number; tx: number; tz: number; start: number }> = [];
  private coverSeen = 0;

  constructor(readonly level: Level, readonly theme: FloorTheme, world: GameWorld) {
    this.buildFloors();
    this.buildWalls();
    this.buildProps();
    this.buildDoors();
    this.buildLights();

    // ---- elevator: a brass-trimmed platform with a status lamp
    const e = level.elevator;
    const base = new Mesh(new CylinderGeometry(2.3, 2.45, 0.16, 36), std(0x241a14, 0.6, 0.1));
    base.position.set(e.x, 0.08, e.z);
    base.receiveShadow = true;
    const rim = new Mesh(new TorusGeometry(2.35, 0.09, 10, 48), brass());
    rim.rotation.x = Math.PI / 2;
    rim.position.set(e.x, 0.2, e.z);
    this.elevatorLamp = glowMaterial(0xff3a2a, 1.4);
    this.elevatorRing = new Mesh(new TorusGeometry(1.9, 0.06, 8, 48), this.elevatorLamp);
    this.elevatorRing.rotation.x = Math.PI / 2;
    this.elevatorRing.position.set(e.x, 0.19, e.z);
    const beamMat = new MeshBasicMaterial({ color: 0xffe3a0, transparent: true, opacity: 0.1, side: DoubleSide, depthWrite: false, blending: AdditiveBlending, toneMapped: false });
    this.elevatorBeam = new Mesh(new CylinderGeometry(2.1, 2.1, 6, 28, 1, true), beamMat);
    this.elevatorBeam.position.set(e.x, 3, e.z);
    const plaque = new Mesh(new PlaneGeometry(2.2, 0.55), new MeshBasicMaterial({ map: labelTexture('ELEVATOR', '#e8c872', '#1a1210'), toneMapped: false }));
    plaque.rotation.x = -Math.PI / 2;
    plaque.position.set(e.x, 0.19, e.z + 0.0);
    this.group.add(base, rim, this.elevatorRing, this.elevatorBeam, plaque);

    // ---- checkpoint marker
    this.checkpointRing = new Mesh(new TorusGeometry(1.1, 0.05, 6, 30), glowMaterial(0x7dff6b, 1.3));
    this.checkpointRing.rotation.x = Math.PI / 2;
    this.checkpointRing.position.set(world.checkpoint.x, 0.2, world.checkpoint.z);
    this.checkpointRing.visible = false;
    this.group.add(this.checkpointRing);

    this.buildPads(world);
    this.group.traverse((o: Object3D) => {
      if (o instanceof Mesh) this.disposables.push(o.geometry as BufferGeometry);
    });
  }

  // --------------------------------------------------------------- floors
  private floorMat(kind: keyof typeof FLOOR_SURFACE): MeshStandardMaterial {
    let m = this.floorMats.get(kind);
    if (!m) {
      const [rough, metal] = FLOOR_SURFACE[kind];
      const tex = floorTexture(kind);
      m = new MeshStandardMaterial({ map: tex, roughness: rough, metalness: metal, bumpMap: tex, bumpScale: 0.25 });
      this.floorMats.set(kind, m);
    }
    return m;
  }

  private buildFloors(): void {
    const { level, theme } = this;
    const addFloor = (box: Box, kind: keyof typeof FLOOR_SURFACE): void => {
      const w = box.maxX - box.minX + 1;
      const h = box.maxZ - box.minZ + 1;
      const geo = new PlaneGeometry(w, h);
      const uv = geo.attributes.uv!;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w / TILE), uv.getY(i) * (h / TILE));
      const m = new Mesh(geo, this.floorMat(kind));
      m.rotation.x = -Math.PI / 2;
      m.position.set((box.minX + box.maxX) / 2, 0, (box.minZ + box.maxZ) / 2);
      m.receiveShadow = true;
      this.group.add(m);
    };
    const rooms = level.rooms.length ? level.rooms : [];
    rooms.forEach((room) => {
      const kind = theme.floors[room.id % theme.floors.length]!;
      addFloor(room.rect, level.spec.kind === 'roulette' ? 'parquet' : kind);
    });
    // rugs in bigger rooms (flat, no collision)
    for (const room of rooms) {
      const w = room.rect.maxX - room.rect.minX;
      const h = room.rect.maxZ - room.rect.minZ;
      if (!theme.rug || w < 14 || h < 11 || level.spec.kind !== 'clear') continue;
      const rug = new Mesh(new PlaneGeometry(w * 0.55, h * 0.5), this.rugMaterial());
      rug.rotation.x = -Math.PI / 2;
      rug.position.set((room.rect.minX + room.rect.maxX) / 2, 0.012, (room.rect.minZ + room.rect.maxZ) / 2);
      rug.receiveShadow = true;
      this.group.add(rug);
    }
    const ground = new Mesh(new PlaneGeometry(500, 500), new MeshBasicMaterial({ color: theme.background }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.05;
    this.group.add(ground);
  }

  private rugMat: MeshStandardMaterial | null = null;
  private rugMaterial(): MeshStandardMaterial {
    if (this.rugMat) return this.rugMat;
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d')!;
    g.fillStyle = '#7a1a26';
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = '#d8b25a';
    g.lineWidth = 10;
    g.strokeRect(10, 10, 236, 236);
    g.lineWidth = 3;
    g.strokeRect(30, 30, 196, 196);
    g.strokeStyle = 'rgba(216,178,90,0.6)';
    for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(128, 128, 16 + i * 18, 0, 7); g.stroke(); }
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    this.rugMat = new MeshStandardMaterial({ map: t, roughness: 1 });
    return this.rugMat;
  }

  // ---------------------------------------------------------------- walls
  private buildWalls(): void {
    const walls = this.level.props.filter((p) => p.kind === 'wall');
    const sides: BufferGeometry[] = [];
    const tops: BufferGeometry[] = [];
    for (const w of walls) {
      const g = wallGeometries(w.box, WALL_HEIGHT);
      sides.push(g.sides);
      tops.push(g.top);
    }
    if (!sides.length) return;
    const wallMat = new MeshStandardMaterial({ map: wallTexture(this.theme.wall), roughness: 0.85 });
    const sideMesh = new Mesh(mergeGeometries(sides)!, wallMat);
    sideMesh.castShadow = sideMesh.receiveShadow = true;
    const topMesh = new Mesh(mergeGeometries(tops)!, std(0x2a1a12, 0.45, 0.1));
    topMesh.castShadow = topMesh.receiveShadow = true;
    this.group.add(sideMesh, topMesh);

    // wall sconces on long walls (small brass lamps with a warm bulb)
    const brassGeos: BufferGeometry[] = [];
    const bulbGeos: BufferGeometry[] = [];
    let n = 0;
    for (const w of walls) {
      const b = w.box;
      const len = Math.max(b.maxX - b.minX, b.maxZ - b.minZ);
      if (len < 6) continue;
      const alongX = b.maxX - b.minX >= b.maxZ - b.minZ;
      const count = Math.floor(len / 8);
      for (let i = 0; i < count; i++) {
        const t = (i + 0.5) / count - 0.5;
        for (const side of [1, -1]) {
          const cx = alongX ? (b.minX + b.maxX) / 2 + t * len : (b.minX + b.maxX) / 2 + side * ((b.maxX - b.minX) / 2 + 0.1);
          const cz = alongX ? (b.minZ + b.maxZ) / 2 + side * ((b.maxZ - b.minZ) / 2 + 0.1) : (b.minZ + b.maxZ) / 2 + t * len;
          const arm = new BoxGeometry(alongX ? 0.3 : 0.2, 0.5, alongX ? 0.2 : 0.3);
          arm.translate(cx, 2.1, cz);
          brassGeos.push(arm);
          const bulb = new BoxGeometry(alongX ? 0.18 : 0.1, 0.26, alongX ? 0.1 : 0.18);
          bulb.translate(cx + (alongX ? 0 : side * 0.1), 2.15, cz + (alongX ? side * 0.1 : 0));
          bulbGeos.push(bulb);
          n++;
        }
      }
    }
    if (n) {
      this.group.add(new Mesh(mergeGeometries(brassGeos)!, brass()));
      this.group.add(new Mesh(mergeGeometries(bulbGeos)!, glowMaterial(this.theme.lamp, 2.0)));
    }
  }

  // ---------------------------------------------------------------- props
  private buildProps(): void {
    let n = 0;
    for (const p of this.level.props) {
      if (p.kind === 'wall') continue;
      n++;
      const g = this.propMesh(p, n);
      g.traverse((o: Object3D) => {
        if (o instanceof Mesh) { o.castShadow = true; o.receiveShadow = true; }
      });
      this.group.add(g);
      if (p.kind === 'pillar' && this.level.spec.kind === 'boss') {
        const x = g.position.x;
        const z = g.position.z;
        this.movers.push({ prop: p, group: g, fx: x, fz: z, tx: x, tz: z, start: -10 });
      }
    }
  }

  private propMesh(p: Prop, n: number): Group {
    switch (p.kind) {
      case 'machine': return this.slotMachine(p, n);
      case 'table': return this.cardTable(p, n);
      case 'sofa': return this.sofa(p, n);
      case 'planter': return this.planter(p);
      case 'cage': return this.cage(p);
      case 'hay': return this.hay(p);
      case 'tree': return this.tree(p, n);
      default: return this.pillar(p);
    }
  }

  /** Palace lounge sofa: two seats back to back around a tall centre rest, so it reads from any side. */
  private sofa(p: Prop, n: number): Group {
    const b = p.box;
    const w = b.maxX - b.minX;
    const d = b.maxZ - b.minZ;
    const L = Math.max(w, d);
    const D = Math.min(w, d);
    const g = new Group();
    g.position.set((b.minX + b.maxX) / 2, 0, (b.minZ + b.maxZ) / 2);
    const inner = new Group();
    const cloth = std(n % 2 ? 0x7a1a26 : 0x1f5a50, 0.85);
    const seatMat = std(n % 2 ? 0x8f2434 : 0x2a7266, 0.85);
    const base = new Mesh(new RoundedBoxGeometry(L, 0.45, D * 0.95, 3, 0.08), cloth);
    base.position.y = 0.42;
    inner.add(base);
    const rest = new Mesh(new RoundedBoxGeometry(L, 1.25, D * 0.22, 3, 0.1), cloth);
    rest.position.y = 0.95;
    inner.add(rest);
    for (const s of [1, -1]) {
      const cushions = Math.max(2, Math.round(L / 1.4));
      for (let i = 0; i < cushions; i++) {
        const c = new Mesh(new RoundedBoxGeometry(L / cushions - 0.08, 0.22, D * 0.36, 2, 0.08), seatMat);
        c.position.set(-L / 2 + (i + 0.5) * (L / cushions), 0.74, s * D * 0.28);
        inner.add(c);
      }
      for (const e of [-1, 1]) {
        const arm = new Mesh(new RoundedBoxGeometry(0.28, 0.75, D * 0.9, 2, 0.08), cloth);
        arm.position.set(e * (L / 2 - 0.14), 0.62, 0);
        inner.add(arm);
        const foot = new Mesh(new CylinderGeometry(0.08, 0.06, 0.12, 8), brass());
        foot.position.set(e * (L / 2 - 0.3), 0.06, s * (D / 2 - 0.2));
        inner.add(foot);
      }
    }
    inner.rotation.y = w >= d ? 0 : Math.PI / 2;
    g.add(inner);
    return g;
  }

  /** Big brass-banded planter with a leafy palm. */
  private planter(p: Prop): Group {
    const b = p.box;
    const r = (b.maxX - b.minX) / 2;
    const g = new Group();
    g.position.set((b.minX + b.maxX) / 2, 0, (b.minZ + b.maxZ) / 2);
    const pot = new Mesh(new CylinderGeometry(r * 0.62, r * 0.48, 1.3, 24), std(0xe8e0cc, 0.45, 0.05));
    pot.position.y = 0.65;
    const band = new Mesh(new TorusGeometry(r * 0.6, 0.07, 8, 32), brass());
    band.rotation.x = Math.PI / 2;
    band.position.y = 1.15;
    const soil = new Mesh(new CylinderGeometry(r * 0.56, r * 0.56, 0.06, 24), std(0x2a1a10, 1));
    soil.position.y = 1.3;
    g.add(pot, band, soil);
    // in a filthy cottage the plants are dead: brown, drooping fronds
    const dead = this.level.spec.kind === 'home' && clutterLevel(this.level.spec.index) >= 2;
    const leaf = std(dead ? 0x6a5328 : 0x2f7a3a, 0.8);
    const leafDark = std(dead ? 0x4a3a1c : 0x225a2c, 0.8);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const frond = new Mesh(new SphereGeometry(0.5, 10, 8), i % 2 ? leaf : leafDark);
      frond.scale.set(1.5, 0.12, 0.42);
      frond.position.set(Math.cos(a) * r * 0.6, 1.9 + (i % 3) * 0.18, Math.sin(a) * r * 0.6);
      frond.rotation.set(0, -a, dead ? 0.9 + (i % 3) * 0.2 : 0.45);
      if (dead) frond.position.y -= 0.3;
      g.add(frond);
    }
    const heart = new Mesh(new SphereGeometry(r * 0.38, 12, 10), leaf);
    heart.position.y = 1.7;
    g.add(heart);
    return g;
  }

  /** An iron-barred beast cage with a mound of hay inside and a warning sign. */
  private cage(p: Prop): Group {
    const b = p.box;
    const w = b.maxX - b.minX;
    const d = b.maxZ - b.minZ;
    const g = new Group();
    g.position.set((b.minX + b.maxX) / 2, 0, (b.minZ + b.maxZ) / 2);
    const iron = std(0x23262b, 0.5, 0.7);
    const H = 2.3;
    const geos: BufferGeometry[] = [];
    const bar = (x: number, z: number): void => {
      const geo = new CylinderGeometry(0.045, 0.045, H, 6);
      geo.translate(x, H / 2, z);
      geos.push(geo);
    };
    const rail = (x: number, y: number, z: number, sx: number, sz: number): void => {
      const geo = new BoxGeometry(sx, 0.1, sz);
      geo.translate(x, y, z);
      geos.push(geo);
    };
    for (let x = -w / 2; x <= w / 2 + 0.01; x += 0.32) { bar(x, -d / 2); bar(x, d / 2); }
    for (let z = -d / 2 + 0.32; z < d / 2 - 0.01; z += 0.32) { bar(-w / 2, z); bar(w / 2, z); }
    for (const y of [0.2, H]) {
      rail(0, y, -d / 2, w, 0.1); rail(0, y, d / 2, w, 0.1); rail(-w / 2, y, 0, 0.1, d); rail(w / 2, y, 0, 0.1, d);
    }
    const bars = new Mesh(mergeGeometries(geos)!, iron);
    bars.castShadow = true;
    g.add(bars);
    const floor = new Mesh(new BoxGeometry(w - 0.2, 0.12, d - 0.2), std(0x3a2e22, 1));
    floor.position.y = 0.06;
    g.add(floor);
    const hayMat = std(0xd8b04a, 1);
    for (let i = 0; i < 6; i++) {
      const tuft = new Mesh(new SphereGeometry(0.5, 8, 6), hayMat);
      tuft.scale.set(1.1, 0.35, 0.8);
      tuft.position.set((i % 3 - 1) * w * 0.25, 0.25, (i < 3 ? -1 : 1) * d * 0.2);
      tuft.rotation.y = i;
      g.add(tuft);
    }
    const sign = new Mesh(new PlaneGeometry(0.9, 0.45), new MeshBasicMaterial({ map: labelTexture('DO NOT FEED', '#2a0f0a', '#e8c872'), toneMapped: false }));
    sign.position.set(0, 1.6, d / 2 + 0.07);
    g.add(sign);
    return g;
  }

  /** Stacked round hay bales. */
  private hay(p: Prop): Group {
    const b = p.box;
    const r = (b.maxX - b.minX) / 2;
    const g = new Group();
    g.position.set((b.minX + b.maxX) / 2, 0, (b.minZ + b.maxZ) / 2);
    const hayMat = std(0xcaa23e, 1);
    const twine = std(0x6a4a1a, 1);
    const bale = (x: number, y: number, z: number, rot: number): void => {
      const m = new Mesh(new CylinderGeometry(r * 0.46, r * 0.46, r * 0.8, 20), hayMat);
      m.rotation.set(Math.PI / 2, 0, rot);
      m.position.set(x, y, z);
      for (const o of [-0.22, 0.22]) {
        const ring = new Mesh(new TorusGeometry(r * 0.465, 0.03, 6, 24), twine);
        ring.position.set(0, o * r, 0);
        ring.rotation.x = Math.PI / 2;
        m.add(ring);
      }
      g.add(m);
    };
    bale(-r * 0.45, r * 0.46, 0, 0);
    bale(r * 0.45, r * 0.46, r * 0.15, 0.4);
    bale(0, r * 1.3, r * 0.05, 1.2);
    return g;
  }

  /** A dense little menagerie tree; the canopy is kept small so it never hides the player. */
  private tree(p: Prop, n: number): Group {
    const b = p.box;
    const g = new Group();
    g.position.set((b.minX + b.maxX) / 2, 0, (b.minZ + b.maxZ) / 2);
    const bark = new MeshStandardMaterial({ map: barkTexture(), roughness: 1 });
    const trunk = new Mesh(new CylinderGeometry(0.28, 0.46, 2.8, 10), bark);
    trunk.position.y = 1.4;
    g.add(trunk);
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7 + n;
      const blob = new Mesh(new SphereGeometry(0.95 - i * 0.08, 12, 10), std(i % 2 ? 0x2e6e30 : 0x245a28, 0.85));
      blob.position.set(Math.cos(a) * 0.45, 3.1 + i * 0.28, Math.sin(a) * 0.45);
      g.add(blob);
    }
    return g;
  }

  private slotMachine(p: Prop, n: number): Group {
    const b = p.box;
    const w = b.maxX - b.minX;
    const d = b.maxZ - b.minZ;
    const alongX = w >= d;
    const L = Math.max(w, d);
    const D = Math.min(w, d);
    const g = new Group();
    g.position.set((b.minX + b.maxX) / 2, 0, (b.minZ + b.maxZ) / 2);
    const inner = new Group();
    g.add(inner);
    const accent = n % 2 ? this.theme.neonA : this.theme.neonB;
    const body = new Mesh(new RoundedBoxGeometry(L, 2.1, D * 0.92, 3, 0.06), std(0x1c1816, 0.45, 0.35));
    body.position.y = 1.05;
    inner.add(body);
    const marquee = new Mesh(
      new RoundedBoxGeometry(L * 1.0, 0.55, D, 3, 0.05),
      new MeshStandardMaterial({ color: 0x2a1a10, emissive: new Color(accent), emissiveIntensity: 0.9, roughness: 0.35 }),
    );
    marquee.position.y = 2.38;
    inner.add(marquee);
    const label = labelTexture(n % 3 === 0 ? 'JACKPOT' : 'LUCKY 7', '#ffe9a8', '#3a0a10');
    const screens = slotScreens();
    for (const s of [1, -1]) {
      const lab = new Mesh(new PlaneGeometry(L * 0.8, 0.4), new MeshBasicMaterial({ map: label, toneMapped: false }));
      lab.position.set(0, 2.38, s * (D / 2 + 0.01));
      lab.rotation.y = s > 0 ? 0 : Math.PI;
      inner.add(lab);
      const tex = screens[(n + (s > 0 ? 0 : 1)) % 3]!;
      const scr = new Mesh(
        new PlaneGeometry(L * 0.74, L * 0.74 * 0.5),
        new MeshStandardMaterial({ color: 0x050505, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.9, roughness: 0.2 }),
      );
      scr.position.set(0, 1.5, s * (D * 0.46 + 0.012));
      scr.rotation.y = s > 0 ? 0 : Math.PI;
      inner.add(scr);
      const deck = new Mesh(new RoundedBoxGeometry(L * 0.86, 0.09, 0.38, 2, 0.03), std(0x303034, 0.35, 0.7));
      deck.position.set(0, 0.95, s * (D * 0.46 + 0.17));
      deck.rotation.x = s * -0.25;
      inner.add(deck);
      const colors = [0xd8262e, 0x2ea84a, 0xf2c230, 0x2e7fc8];
      for (let i = 0; i < 4; i++) {
        const btn = new Mesh(new CylinderGeometry(0.07, 0.07, 0.05, 12), glowMaterial(colors[i]!, 0.9));
        btn.position.set((i - 1.5) * 0.28 * Math.min(1, L / 2), 0.99, s * (D * 0.46 + 0.19));
        inner.add(btn);
      }
    }
    const stool = new Group();
    stool.add(new Mesh(new CylinderGeometry(0.3, 0.3, 0.12, 16), std(0x7a1a26, 0.5)));
    const stem = new Mesh(new CylinderGeometry(0.05, 0.07, 0.5, 8), std(0xb8b8c0, 0.3, 0.9));
    stem.position.y = -0.3;
    stool.add(stem);
    stool.position.set(0, 0.62, D / 2 + 0.85);
    inner.add(stool);
    inner.rotation.y = alongX ? 0 : Math.PI / 2;
    return g;
  }

  private cardTable(p: Prop, n: number): Group {
    const b = p.box;
    const r = (b.maxX - b.minX) / 2;
    const g = new Group();
    g.position.set((b.minX + b.maxX) / 2, 0, (b.minZ + b.maxZ) / 2);
    const feltKind = this.theme.id === 'party' ? 'carpetTeal' : 'felt';
    const felt = new MeshStandardMaterial({ map: floorTexture(feltKind === 'felt' ? 'felt' : 'carpetTeal'), roughness: 1 });
    const base = new Mesh(new CylinderGeometry(r * 0.38, r * 0.5, 0.9, 20), wood());
    base.position.y = 0.45;
    const top = new Mesh(new CylinderGeometry(r, r, 0.14, 40), felt);
    top.position.y = 0.97;
    const rim = new Mesh(new TorusGeometry(r, 0.17, 12, 48), std(0x2a1710, 0.45, 0.1));
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 1.02;
    const line = new Mesh(new TorusGeometry(r * 0.68, 0.015, 6, 48), brass());
    line.rotation.x = Math.PI / 2;
    line.position.y = 1.05;
    g.add(base, top, rim, line);
    const chipColors = [0xc8202c, 0x1a1a1a, 0x2e6fc8, 0xf4f0e0, 0x2ea84a];
    for (let s = 0; s < 5; s++) {
      const a = (s / 5) * Math.PI * 2 + n;
      const stack = 3 + ((s + n) % 4);
      for (let c = 0; c < stack; c++) {
        const chip = new Mesh(new CylinderGeometry(0.15, 0.15, 0.035, 14), std(chipColors[(s + c) % 5]!, 0.45));
        chip.position.set(Math.cos(a) * r * 0.45, 1.07 + c * 0.037, Math.sin(a) * r * 0.45);
        g.add(chip);
      }
    }
    for (let i = 0; i < 4; i++) {
      const card = new Mesh(new BoxGeometry(0.22, 0.01, 0.32), std(0xf4f0e8, 0.6));
      card.position.set(-0.25 + i * 0.2, 1.06, 0.5);
      card.rotation.y = (i - 1.5) * 0.25;
      g.add(card);
    }
    return g;
  }

  private pillar(p: Prop): Group {
    const b = p.box;
    const r = (b.maxX - b.minX) / 2;
    const g = new Group();
    g.position.set((b.minX + b.maxX) / 2, 0, (b.minZ + b.maxZ) / 2);
    const concrete = this.theme.wall === 'concrete';
    const shaftMat = concrete ? new MeshStandardMaterial({ map: floorTexture('concrete'), roughness: 0.9 }) : std(0xe4ddd0, 0.28, 0.05);
    const trim = concrete ? std(0xe8a020, 0.5) : brass();
    const shaft = new Mesh(new CylinderGeometry(r * 0.85, r * 0.9, WALL_HEIGHT, 24), shaftMat);
    shaft.position.y = WALL_HEIGHT / 2;
    const baseM = new Mesh(new CylinderGeometry(r * 1.15, r * 1.2, 0.3, 24), trim);
    baseM.position.y = 0.15;
    const cap = new Mesh(new CylinderGeometry(r * 1.25, r * 1.0, 0.35, 24), trim);
    cap.position.y = WALL_HEIGHT - 0.17;
    g.add(shaft, baseM, cap);
    return g;
  }

  // ---------------------------------------------------------------- doors
  private buildDoors(): void {
    const frame = wood();
    const frameGeos: BufferGeometry[] = [];
    for (const door of this.level.doors) {
      const b = door.box;
      if (!door.vip) {
        // simple doorway: two wooden posts
        const post = (x: number, z: number, sx: number, sz: number): void => {
          const g = new BoxGeometry(sx, WALL_HEIGHT, sz);
          g.translate(x, WALL_HEIGHT / 2, z);
          frameGeos.push(g);
        };
        if (door.wallAlongZ) {
          const tt = b.maxX - b.minX + 0.12;
          post((b.minX + b.maxX) / 2, b.minZ, tt, 0.22);
          post((b.minX + b.maxX) / 2, b.maxZ, tt, 0.22);
        } else {
          const tt = b.maxZ - b.minZ + 0.12;
          post(b.minX, (b.minZ + b.maxZ) / 2, 0.22, tt);
          post(b.maxX, (b.minZ + b.maxZ) / 2, 0.22, tt);
        }
        this.swingDoor(door);
        continue;
      }
      this.vipDoor(door);
    }
    if (frameGeos.length) {
      const m = new Mesh(mergeGeometries(frameGeos)!, frame);
      m.castShadow = m.receiveShadow = true;
      this.group.add(m);
    }
  }

  /** A plain doorway also gets a swing door resting ajar; kicking it throws it open (see PlayerSystem.slamDoor). */
  private swingDoor(door: Door): void {
    const b = door.box;
    const L = door.wallAlongZ ? b.maxZ - b.minZ : b.maxX - b.minX;
    const root = new Group();
    root.position.set((b.minX + b.maxX) / 2, 0, (b.minZ + b.maxZ) / 2);
    root.rotation.y = door.wallAlongZ ? 0 : Math.PI / 2;
    const pivot = new Group();
    pivot.position.z = -L / 2;
    const leaf = new Mesh(new RoundedBoxGeometry(0.14, WALL_HEIGHT - 0.35, L - 0.1, 2, 0.03), std(0x5a3018, 0.45, 0.08));
    leaf.position.set(0, (WALL_HEIGHT - 0.35) / 2, L / 2);
    leaf.castShadow = leaf.receiveShadow = true;
    const knob = new Mesh(new SphereGeometry(0.07, 10, 8), brass());
    knob.position.set(0.1, 1.25, L - 0.35);
    pivot.add(leaf, knob);
    root.add(pivot);
    const rest = (door.id % 2 === 0 ? 1 : -1) * 1.3;
    pivot.rotation.y = rest;
    this.group.add(root);
    this.swings.set(door.id, { pivot, rest });
  }

  private vipDoor(door: Door): void {
    const b = door.box;
    const L = door.wallAlongZ ? b.maxZ - b.minZ : b.maxX - b.minX;
    const T = door.wallAlongZ ? b.maxX - b.minX : b.maxZ - b.minZ;
    const root = new Group();
    root.position.set((b.minX + b.maxX) / 2, 0, (b.minZ + b.maxZ) / 2);
    root.rotation.y = door.wallAlongZ ? 0 : Math.PI / 2;
    const leafMat = std(0x4a2414, 0.4, 0.1);
    const leaves: Group[] = [];
    for (const s of [1, -1]) {
      const pivot = new Group();
      pivot.position.z = s * (L / 2);
      const leaf = new Mesh(new RoundedBoxGeometry(T * 0.8, WALL_HEIGHT - 0.25, L / 2 - 0.04, 2, 0.04), leafMat);
      leaf.position.set(0, (WALL_HEIGHT - 0.25) / 2, -s * (L / 4));
      leaf.castShadow = leaf.receiveShadow = true;
      pivot.add(leaf);
      const handle = new Mesh(new CylinderGeometry(0.05, 0.05, 0.7, 8), brass());
      handle.position.set(T * 0.5, 1.5, -s * (L / 2 - 0.35));
      pivot.add(handle);
      const handle2 = handle.clone();
      handle2.position.x = -T * 0.5;
      pivot.add(handle2);
      if (s > 0 && door.unlockWing !== null) {
        const plaque = new Mesh(new PlaneGeometry(0.9, 0.45), new MeshBasicMaterial({ map: labelTexture('VIP', '#e8c872', '#2a0f0a'), toneMapped: false }));
        plaque.position.set(T * 0.41, 2.5, -L / 4);
        plaque.rotation.y = Math.PI / 2;
        pivot.add(plaque);
        const plaque2 = plaque.clone();
        plaque2.position.x = -T * 0.41;
        plaque2.rotation.y = -Math.PI / 2;
        pivot.add(plaque2);
      }
      root.add(pivot);
      leaves.push(pivot);
    }
    this.group.add(root);
    this.doors.set(door.id, { leaves, openedAt: null });
  }

  // --------------------------------------------------------------- lights
  /** Fake warm light pools on the floor (one instanced draw call) around sconces and room centres. */
  private buildLights(): void {
    const spots: Array<{ x: number; z: number; r: number; k: number }> = [];
    for (const room of this.level.rooms) {
      const w = room.rect.maxX - room.rect.minX;
      const h = room.rect.maxZ - room.rect.minZ;
      const cx = (room.rect.minX + room.rect.maxX) / 2;
      const cz = (room.rect.minZ + room.rect.maxZ) / 2;
      const r = Math.min(Math.max(w, h) * 0.6, 14);
      spots.push({ x: cx, z: cz, r, k: 0.55 });
      if (w > 18) { spots.push({ x: cx - w * 0.28, z: cz, r: r * 0.7, k: 0.4 }); spots.push({ x: cx + w * 0.28, z: cz, r: r * 0.7, k: 0.4 }); }
    }
    const max = 48;
    const mesh = new InstancedMesh(
      new PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: AdditiveBlending, color: new Color(this.theme.lamp).multiplyScalar(0.5), toneMapped: false }),
      Math.min(max, spots.length),
    );
    const m = new Matrix4();
    spots.slice(0, max).forEach((s, i) => {
      m.makeScale(s.r * 2, 1, s.r * 2).setPosition(s.x, 0.03, s.z);
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, new Color(1, 1, 1).multiplyScalar(s.k * (1.2 - this.theme.darkness * 0.5)));
    });
    mesh.frustumCulled = false;
    this.group.add(mesh);
  }

  private buildPads(world: GameWorld): void {
    for (const pad of world.pads) {
      const color = pad.color === 'red' ? 0xb0192a : pad.color === 'green' ? 0x1a7a3a : 0x1a1a1e;
      const label = pad.color === 'red' ? 'RED' : pad.color === 'green' ? 'ZERO' : 'BLACK';
      const mat = new MeshStandardMaterial({ color, roughness: 0.9, emissive: new Color(color), emissiveIntensity: 0.08 });
      const disc = new Mesh(new CylinderGeometry(pad.radius, pad.radius, 0.1, 48), mat);
      disc.position.set(pad.x, 0.06, pad.z);
      disc.receiveShadow = true;
      const ring = new Mesh(new TorusGeometry(pad.radius - 0.25, 0.07, 6, 48), std(0xe8c872, 0.35, 0.8));
      ring.rotation.x = Math.PI / 2;
      ring.position.set(pad.x, 0.13, pad.z);
      const text = new Mesh(
        new PlaneGeometry(pad.radius * 1.2, pad.radius * 0.6),
        new MeshBasicMaterial({ map: labelTexture(label, '#f4e6c0', '#00000000'), transparent: true, toneMapped: false, depthWrite: false }),
      );
      text.rotation.x = -Math.PI / 2;
      text.position.set(pad.x, 0.125, pad.z);
      this.group.add(disc, ring, text);
      this.padMeshes.push({ disc, mat, color });
    }
  }

  /** Per-frame updates of the few dynamic parts. `now` is the scene clock in seconds. */
  update(world: GameWorld, now: number): void {
    for (const door of this.level.doors) {
      const v = this.doors.get(door.id);
      if (!v) continue;
      if (door.open && v.openedAt === null) v.openedAt = now;
      const t = v.openedAt === null ? 0 : Math.min(1, (now - v.openedAt) / 0.8);
      const eased = 1 - (1 - t) * (1 - t);
      v.leaves.forEach((pivot, i) => {
        pivot.rotation.y = (i === 0 ? 1 : -1) * eased * 1.75;
      });
    }

    for (const door of this.level.doors) {
      const s = this.swings.get(door.id);
      if (!s) continue;
      // thrown wide open by the kick, then it settles back to its resting angle
      const k = door.slam > 0 ? Math.sin((door.slam / 0.5) * Math.PI) : 0;
      s.pivot.rotation.y = s.rest + Math.sign(s.rest) * k * 0.85;
    }
    if (this.coverSeen !== this.level.coverVersion) {
      this.coverSeen = this.level.coverVersion;
      for (const m of this.movers) {
        m.fx = m.group.position.x;
        m.fz = m.group.position.z;
        m.tx = (m.prop.box.minX + m.prop.box.maxX) / 2;
        m.tz = (m.prop.box.minZ + m.prop.box.maxZ) / 2;
        m.start = now;
      }
    }
    for (const m of this.movers) {
      const t = Math.min(1, (now - m.start) / 0.6);
      const e = 1 - (1 - t) * (1 - t);
      m.group.position.set(m.fx + (m.tx - m.fx) * e, Math.sin(t * Math.PI) * 3.2, m.fz + (m.tz - m.fz) * e);
      m.group.rotation.y = t < 1 ? t * 6.28 : 0;
    }

    const open = world.portalOpen;
    this.elevatorBeam.visible = open;
    this.elevatorLamp.color.setHex(open ? 0x7dff6b : 0xff3a2a).multiplyScalar(open ? 1.5 + Math.sin(now * 5) * 0.5 : 0.9 + Math.sin(now * 2) * 0.2);
    this.elevatorBeam.rotation.y = now * 0.6;

    this.checkpointRing.visible = world.checkpoint.x !== this.level.spawn.x || world.checkpoint.z !== this.level.spawn.z;
    this.checkpointRing.position.set(world.checkpoint.x, 0.2, world.checkpoint.z);

    world.pads.forEach((pad, i) => {
      const p = this.padMeshes[i];
      if (!p) return;
      const winner = world.padWinner === pad.color;
      const loser = world.padWinner !== null && !winner;
      const pulse = Math.sin(now * (world.padWinner ? 14 : 4)) * 0.5 + 0.5;
      p.mat.emissive.setHex(loser ? 0xff2a10 : winner ? 0xffe27a : p.color);
      p.mat.emissiveIntensity = loser ? 0.4 + pulse * 0.8 : winner ? 0.5 + pulse * 0.7 : 0.08 + pulse * 0.06;
    });
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
    this.group.removeFromParent();
  }
}
