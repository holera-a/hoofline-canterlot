/**
 * Procedural creature models (no asset files). Everything is built from
 * smooth primitives with physically based materials so the lights and shadows
 * of the level do the work. Creatures face +X in local space; the scene rotates them.
 */
import {
  BackSide, BoxGeometry, BufferGeometry, CatmullRomCurve3, LatheGeometry, Vector2, Color, ConeGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group,
  Material, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, SphereGeometry, Shape, TorusGeometry, TubeGeometry, Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { EnemyId } from '../../domain/content/enemies';
import type { WeaponId } from '../../domain/content/weapons';
import { barkTexture } from './textures';

const ALERT_COLOR = new Color(3, 0.4, 0.3);
const SPH = new SphereGeometry(0.5, 20, 14);
const CYL = new CylinderGeometry(0.5, 0.5, 1, 16);
const BOX = new BoxGeometry(1, 1, 1);
const CONE = new ConeGeometry(0.5, 1, 14);

/** A bright, bloom-friendly colour (used for magic, eyes and signs; everything else is shaded). */
export const glowMaterial = (hex: number, intensity = 1.8): MeshBasicMaterial => {
  const m = new MeshBasicMaterial({ color: hex, toneMapped: false });
  m.color.multiplyScalar(intensity);
  return m;
};

export const std = (color: number, roughness = 0.7, metalness = 0): MeshStandardMaterial =>
  new MeshStandardMaterial({ color, roughness, metalness });

function mesh(geo: BufferGeometry, mat: Material, sx = 1, sy = 1, sz = 1, x = 0, y = 0, z = 0): Mesh {
  const m = new Mesh(geo, mat);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  return m;
}
const ell = (mat: Material, sx: number, sy: number, sz: number, x = 0, y = 0, z = 0): Mesh => mesh(SPH, mat, sx, sy, sz, x, y, z);

/** A tube that tapers from radius r0 to r1 along the given points (mane locks, tails, tentacles). */
function strand(points: ReadonlyArray<readonly [number, number, number]>, r0: number, r1: number, mat: Material, segs = 16, radial = 8): Mesh {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(p[0], p[1], p[2])));
  const geo = new TubeGeometry(curve, segs, 1, radial, false);
  const pos = geo.attributes.position!;
  const c = new Vector3();
  const v = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    const ring = Math.floor(i / (radial + 1));
    const t = ring / segs;
    curve.getPointAt(t, c);
    v.fromBufferAttribute(pos, i).sub(c).multiplyScalar(r0 + (r1 - r0) * t).add(c);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return new Mesh(geo, mat);
}

const OUTLINE_MAT = new MeshBasicMaterial({ color: 0x1a0d14, side: BackSide });
OUTLINE_MAT.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += normalize(normal) * 0.06;');
};

/** Adds a dark inverted-hull outline: ink lines make the creatures read against any floor from above. */
function outlined<T extends Mesh>(m: T): T {
  const shell = new Mesh(m.geometry, OUTLINE_MAT);
  shell.userData.outline = true;
  m.add(shell);
  return m;
}

/** Smooth body of revolution along X (rump at -x, chest at +x). */
function barrel(len: number, profile: (t: number) => number): BufferGeometry {
  const pts: Vector2[] = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    pts.push(new Vector2(Math.max(0.001, profile(t)), -len / 2 + len * t));
  }
  const geo = new LatheGeometry(pts, 28);
  geo.rotateZ(-Math.PI / 2);
  return geo;
}

const legGeo = new Map<string, CylinderGeometry>();
function taper(rTop: number, rBottom: number, h: number): CylinderGeometry {
  const key = `${rTop}|${rBottom}|${h}`;
  let g = legGeo.get(key);
  if (!g) { g = new CylinderGeometry(rTop, rBottom, h, 12); legGeo.set(key, g); }
  return g;
}

export type GibKind = 'torso' | 'head' | 'limb' | 'tail' | 'wing';
export interface GibPart { obj: Object3D; kind: GibKind }

/** Handles the animation code needs. */
export interface CreatureRig {
  readonly root: Group;
  /** Everything that should flash white when hit. */
  readonly bodyMaterials: MeshStandardMaterial[];
  readonly eyeMaterials: MeshBasicMaterial[];
  readonly legs: Group[];
  readonly wings: Group[];
  readonly head: Group | null;
  readonly tail: Group | null;
  readonly body: Group;
  /** Base y offset (flyers hover). */
  readonly hover: number;
  readonly baseEyeColors: Color[];
  /** Pieces that can be torn off when the creature dies. */
  readonly gibs: GibPart[];
  /** Blood colour of this creature (null = no blood: wood, candy ...). */
  readonly blood: number | null;
  /** Orbiting magic orbs (mages). */
  readonly orbs?: Group;
}

interface PonyOptions {
  coat: number;
  coatRough?: number;
  coatMetal?: number;
  mane: number[];
  maneStyle?: 'flow' | 'spiky';
  eyes: number;
  /** Eyes are emissive slits (changelings) instead of cute round eyes. */
  glowEyes?: boolean;
  horn?: number;
  jaggedHorn?: boolean;
  wings?: { color: number; opacity: number };
  scale?: number;
  hover?: number;
  slim?: boolean;
  holes?: boolean;
  fangs?: boolean;
  hoof?: number;
  vest?: boolean;
  hat?: boolean;
  cutie?: number;
  blood: number | null;
}

function insectWing(len: number, wid: number, mat: Material): Group {
  const g = new Group();
  const s = new Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(len * 0.2, wid * 0.7, len * 0.8, wid * 0.6, len, 0);
  s.bezierCurveTo(len * 0.8, -wid * 0.35, len * 0.25, -wid * 0.3, 0, 0);
  const geo = new ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2); // lie flat in XZ
  const blade = new Mesh(geo, mat);
  g.add(blade);
  const vein = std(0x203a38, 0.6);
  for (let i = 0; i < 4; i++) {
    const v = mesh(BOX, vein, len * (0.9 - i * 0.12), 0.012, 0.012, len * 0.45, 0.014, wid * (0.12 - i * 0.12));
    v.rotation.y = (i - 1.2) * 0.18;
    g.add(v);
  }
  return g;
}

/** The pony builder used by the player, changelings and piñatas. */
export function buildPony(o: PonyOptions): CreatureRig {
  const root = new Group();
  const body = new Group();
  root.add(body);
  const bodyMaterials: MeshStandardMaterial[] = [];
  const mat = (color: number, rough: number, metal = 0): MeshStandardMaterial => {
    const m = std(color, rough, metal);
    bodyMaterials.push(m);
    return m;
  };
  const coat = mat(o.coat, o.coatRough ?? 0.72, o.coatMetal ?? 0);
  const hoofMat = std(o.hoof ?? 0x2a2a30, 0.35, 0.1);
  const slim = o.slim ? 0.84 : 1;
  const gibs: GibPart[] = [];

  // ---------------- torso (one group so it can fall as a single piece)
  const torso = new Group();
  // one smooth barrel: deep chest, tucked waist, round rump
  const trunk = outlined(new Mesh(barrel(1.9, (t) => Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)) ** 0.8 * (0.36 + 0.1 * t - 0.05 * Math.sin(t * 6.28)) * slim), coat));
  trunk.scale.set(1, 1.08, 0.92);
  trunk.position.set(0.02, 1.0, 0);
  torso.add(trunk);
  const neck = outlined(strand([[0.5, 1.15, 0], [0.72, 1.45, 0], [0.92, 1.76, 0], [1.04, 1.92, 0]], 0.3 * slim, 0.17 * slim, coat, 12, 14));
  torso.add(neck);
  if (o.vest) {
    const vest = mat(0x7a1424, 0.5);
    const band = new Mesh(barrel(0.5, (t) => 0.495 * Math.pow(Math.max(0, 1 - (2 * t - 1) ** 6), 0.5) * slim), vest);
    band.scale.set(1, 1.08, 0.92);
    band.position.set(0.28, 1.0, 0);
    torso.add(band);
    const gold = std(0xd8a838, 0.25, 0.9);
    for (let i = 0; i < 3; i++) torso.add(ell(gold, 0.07, 0.07, 0.07, 0.1 + i * 0.18, 1.5, 0));
  }
  if (o.cutie !== undefined) {
    const mark = std(o.cutie, 0.3, 0.2);
    for (const z of [0.37, -0.37]) torso.add(mesh(CYL, mark, 0.2, 0.025, 0.2, -0.45, 1.0, z).rotateX(Math.PI / 2));
  }
  // neck mane: a cascade of locks flowing down the back of the neck
  const maneGroup = new Group();
  const maneMats = o.mane.map((c) => std(c, 0.55));
  if (o.maneStyle === 'spiky') {
    maneMats.forEach((m, i) => {
      for (let k = 0; k < 6; k++) {
        const spike = mesh(CONE, m, 0.18, 0.5 - k * 0.04, 0.12, 0.62 + k * 0.07 - i * 0.02, 1.45 + k * 0.09, (i - 1) * 0.07);
        spike.rotation.z = 0.9 + k * 0.1;
        maneGroup.add(spike);
      }
    });
  } else {
    maneMats.forEach((m, i) => {
      const dz = (i - (maneMats.length - 1) / 2) * 0.05;
      maneGroup.add(strand([[1.12, 2.16, dz], [0.94, 2.02, dz * 1.1], [0.74, 1.78, dz * 1.2], [0.48, 1.54, dz * 1.35], [0.2, 1.42, dz * 1.5]], 0.09, 0.025, m));
    });
  }
  torso.add(maneGroup);
  body.add(torso);
  gibs.push({ obj: torso, kind: 'torso' });

  // ---------------- legs (pivot groups so they swing)
  const legs: Group[] = [];
  for (const [x, z] of [[0.55, 0.25], [0.55, -0.25], [-0.55, 0.25], [-0.55, -0.25]] as const) {
    const pivot = new Group();
    pivot.position.set(x, 0.72, z);
    const r = 0.15 * slim;
    const hind = x < 0;
    const pts: Array<[number, number, number]> = hind
      ? [[0, 0, 0], [-0.1, -0.2, 0], [0.03, -0.42, 0], [0, -0.58, 0]]
      : [[0, 0, 0], [0.02, -0.26, 0], [0, -0.58, 0]];
    pivot.add(outlined(strand(pts, r, r * 0.46, coat, 10, 10)));
    pivot.add(ell(coat, r * 1.5, r * 1.3, r * 1.5, 0, -0.5, 0)); // fetlock
    pivot.add(outlined(mesh(taper(r * 0.62, r * 0.78, 0.12), hoofMat, 1, 1, 1, 0.01, -0.64, 0)));
    if (o.holes) {
      const hole = std(0x0a0c0e, 0.9);
      for (let k = 0; k < 3; k++) pivot.add(mesh(CYL, hole, 0.085, r * 2.12, 0.085, 0, -0.18 - k * 0.15, 0).rotateX(Math.PI / 2));
    }
    body.add(pivot);
    legs.push(pivot);
    gibs.push({ obj: pivot, kind: 'limb' });
  }

  // ---------------- head
  const head = new Group();
  head.position.set(1.12, 1.9, 0);
  head.scale.setScalar(1.2); // big cartoon head: it has to read from straight above
  head.add(outlined(ell(coat, 0.6, 0.54 * slim, 0.54 * slim, 0.08, 0, 0)));
  head.add(outlined(ell(coat, 0.42, 0.32 * slim, 0.36 * slim, 0.46, -0.14, 0)));
  head.add(ell(coat, 0.22, 0.3 * slim, 0.2, 0.28, -0.14, 0.2));
  head.add(ell(coat, 0.22, 0.3 * slim, 0.2, 0.28, -0.14, -0.2)); // cheeks
  head.add(ell(std(0x1a1218, 0.5), 0.07, 0.06, 0.08, 0.64, -0.08, 0.1));
  head.add(ell(std(0x1a1218, 0.5), 0.07, 0.06, 0.08, 0.64, -0.08, -0.1));
  const eyeMats: MeshBasicMaterial[] = [];
  for (const z of [1, -1]) {
    if (o.glowEyes) {
      const eye = glowMaterial(o.eyes, 2.4);
      eyeMats.push(eye);
      const e = ell(eye, 0.18, 0.1, 0.09, 0.24, 0.08, 0.2 * z);
      e.rotation.y = -0.4 * z;
      head.add(e);
      head.add(ell(std(0x000000, 1), 0.03, 0.12, 0.04, 0.27, 0.08, 0.22 * z));
    } else {
      head.add(ell(std(0xfdfdfd, 0.25), 0.2, 0.25, 0.1, 0.23, 0.07, 0.2 * z));
      const iris = glowMaterial(o.eyes, 1.0);
      eyeMats.push(iris);
      head.add(ell(iris, 0.14, 0.2, 0.06, 0.25, 0.06, 0.25 * z));
      head.add(ell(std(0x0b0710, 0.3), 0.07, 0.11, 0.05, 0.27, 0.06, 0.27 * z));
      head.add(ell(glowMaterial(0xffffff, 1.5), 0.04, 0.05, 0.03, 0.3, 0.12, 0.28 * z));
    }
    const ear = mesh(CONE, coat, 0.2, 0.44, 0.12, -0.1, 0.4, 0.19 * z);
    ear.rotation.x = -0.3 * z;
    head.add(ear);
    head.add(mesh(CONE, std(0xd08a96, 0.8), 0.12, 0.3, 0.05, -0.07, 0.38, 0.19 * z).rotateX(-0.3 * z));
    if (o.fangs) {
      head.add(mesh(CONE, std(0xf4f0e0, 0.3), 0.05, 0.16, 0.05, 0.6, -0.3, 0.09 * z).rotateZ(Math.PI));
    }
  }
  if (o.horn !== undefined) {
    const hornMat = o.jaggedHorn ? std(0x1a2a26, 0.3, 0.3) : std(o.horn, 0.18, 0.55);
    const horn = new Group();
    const shaft = mesh(CONE, hornMat, o.jaggedHorn ? 0.16 : 0.15, o.jaggedHorn ? 0.9 : 1.15, o.jaggedHorn ? 0.16 : 0.15, 0, 0.55, 0);
    horn.add(shaft);
    if (!o.jaggedHorn) {
      for (let k = 0; k < 5; k++) horn.add(mesh(new TorusGeometry(0.07 - k * 0.011, 0.014, 6, 14), std(0xffffff, 0.2, 0.4), 1, 1, 1, 0, 0.16 + k * 0.17, 0).rotateX(Math.PI / 2));
    } else {
      for (const [y, s] of [[0.3, 1], [0.55, -1]] as const) horn.add(mesh(CONE, hornMat, 0.07, 0.22, 0.07, 0.07 * s, y, 0).rotateZ(-0.9 * s));
    }
    horn.position.set(0.22, 0.2, 0);
    horn.rotation.z = -0.8;
    head.add(horn);
  }
  if (o.maneStyle === 'spiky') {
    maneMats.forEach((m, i) => head.add(mesh(CONE, m, 0.1, 0.36, 0.1, 0.1 + i * 0.12, 0.34, 0).rotateZ(-0.5)));
  } else {
    maneMats.forEach((m, i) => {
      const dz = (i - (maneMats.length - 1) / 2) * 0.08;
      head.add(strand([[-0.12, 0.28, dz], [0.12, 0.4, dz * 1.2], [0.36, 0.34, dz * 1.1], [0.5, 0.12, dz * 0.8]], 0.07, 0.02, m, 10));
    });
  }
  if (o.hat) {
    const felt = std(0x16121a, 0.5);
    const hat = new Group();
    hat.add(mesh(CYL, felt, 0.26, 0.3, 0.26, 0, 0.17, 0));
    hat.add(mesh(CYL, felt, 0.46, 0.03, 0.46, 0, 0.02, 0));
    hat.add(mesh(CYL, std(0xb3222e, 0.45), 0.27, 0.07, 0.27, 0, 0.06, 0));
    hat.position.set(-0.1, 0.2, 0.2); // jaunty: perched on the back of the head, off to one side
    hat.rotation.set(-0.5, 0, 0.7);
    head.add(hat);
  }
  body.add(head);
  gibs.push({ obj: head, kind: 'head' });

  // ---------------- tail
  const tail = new Group();
  tail.position.set(-0.84, 1.12, 0);
  maneMats.forEach((m, i) => {
    const dz = (i - (maneMats.length - 1) / 2) * 0.06;
    tail.add(strand([[0, 0, dz * 0.4], [-0.28, 0.1, dz * 1.2], [-0.62, -0.06, dz * 1.7], [-0.8, -0.4, dz * 2.1], [-0.78, -0.76, dz * 2.3]], 0.13, 0.03, m, 18));
  });
  body.add(tail);
  gibs.push({ obj: tail, kind: 'tail' });

  // ---------------- wings
  const wings: Group[] = [];
  if (o.wings) {
    const wmat = new MeshStandardMaterial({
      color: o.wings.color, transparent: true, opacity: o.wings.opacity, roughness: 0.2, side: DoubleSide, emissive: new Color(o.wings.color).multiplyScalar(0.25),
    });
    for (const z of [1, -1]) {
      const wing = new Group();
      const blade = insectWing(1.05, 0.5, wmat);
      blade.rotation.y = z > 0 ? -2.1 : 2.1;
      wing.add(blade);
      wing.position.set(-0.05, 1.42, 0.28 * z);
      body.add(wing);
      wings.push(wing);
      gibs.push({ obj: wing, kind: 'wing' });
    }
  }

  root.scale.setScalar(o.scale ?? 1);
  return {
    root, bodyMaterials, eyeMaterials: eyeMats, legs, wings, head, tail, body,
    hover: o.hover ?? 0, baseEyeColors: eyeMats.map((m) => m.color.clone()), gibs, blood: o.blood,
  };
}

export function buildPlayer(): CreatureRig {
  return buildPony({
    coat: 0x8f63c4, coatRough: 0.62, mane: [0xc93a34, 0xe8832a, 0xecc23a, 0x3fa55e, 0x2e7fc8, 0x7a4fc2],
    eyes: 0x6a2bd0, horn: 0xe9e0ff, cutie: 0xf2c94c, vest: true, hat: true, scale: 1.05, blood: 0xc4161f,
  });
}

function buildChangeling(mage: boolean): CreatureRig {
  const rig = buildPony({
    coat: mage ? 0x30264a : 0x2a3a42, coatRough: 0.42, coatMetal: 0.25,
    mane: mage ? [0x3fbf9c, 0x2a8f7c, 0x1f6a60] : [0x4fb5a8, 0x2a7a78],
    maneStyle: 'spiky', eyes: mage ? 0x9dff3a : 0x38e8ff, glowEyes: true,
    horn: 0x1a2a26, jaggedHorn: true, wings: { color: 0x8be8d8, opacity: 0.5 },
    scale: mage ? 1.2 : 1, hover: 0.28, slim: true, holes: true, fangs: true, hoof: 0x14181c, blood: 0xb3131f,
  });
  (rig.bodyMaterials[0] as MeshStandardMaterial).emissive.setHex(mage ? 0x140c24 : 0x0a1a1c);
  if (mage) {
    // hooded robe over the shoulders and a pair of orbiting orbs
    const robe = std(0x3a1f55, 0.7);
    rig.bodyMaterials.push(robe);
    const cloak = new Group();
    cloak.add(ell(robe, 1.1, 0.95, 0.95, 0.3, 1.08, 0));
    rig.body.add(cloak);
    rig.gibs.push({ obj: cloak, kind: 'torso' });
    const orbs = new Group();
    for (let i = 0; i < 2; i++) {
      const orb = new Mesh(SPH, glowMaterial(0x9dff3a, 2.4));
      orb.scale.setScalar(0.17);
      orb.position.set(Math.cos(i * Math.PI) * 1.1, 2.4, Math.sin(i * Math.PI) * 1.1);
      orbs.add(orb);
    }
    rig.body.add(orbs);
    return { ...rig, orbs };
  }
  return rig;
}

function buildPinata(gold: boolean): CreatureRig {
  const base = gold ? 0xf2b822 : 0xff7fb8;
  const rig = buildPony({
    coat: base, coatRough: gold ? 0.25 : 0.9, coatMetal: gold ? 0.85 : 0,
    mane: gold ? [0xfff2b0, 0xffd23f] : [0x4dd2ff, 0xffe14d, 0xff4d6b],
    eyes: 0x1a1a1a, scale: gold ? 1.15 : 1.05, hover: 0.05, blood: null, hoof: 0x6a3a1a,
  });
  // fringe: layered crepe paper strips along the body, merged per colour (3 draw calls)
  const palette = gold ? [0xffffff, 0xffe27a, 0xf2b822] : [0x4dd2ff, 0xffe14d, 0x7dff6b];
  const geos: BufferGeometry[][] = palette.map(() => []);
  for (let ring = 0; ring < 5; ring++) {
    const x = -0.7 + ring * 0.36;
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2;
      const g = new BoxGeometry(0.2, 0.05, 0.16);
      g.rotateZ(-0.7);
      g.rotateX(a);
      g.translate(x, 0.98 + Math.sin(a) * 0.4, Math.cos(a) * 0.38);
      geos[ring % 3]!.push(g);
    }
  }
  palette.forEach((c, i) => {
    const m = new Mesh(mergeGeometries(geos[i]!)!, std(c, 0.9));
    rig.body.add(m);
    rig.gibs.push({ obj: m, kind: 'torso' });
  });
  return rig;
}

function buildWolf(): CreatureRig {
  const root = new Group();
  const body = new Group();
  root.add(body);
  const bark = new MeshStandardMaterial({ map: barkTexture(), roughness: 0.95 });
  const darkBark = new MeshStandardMaterial({ map: barkTexture(), color: 0x7a6048, roughness: 1 });
  const moss = std(0x4f7a2e, 1);
  const bodyMaterials = [bark, darkBark];
  const gibs: GibPart[] = [];
  const log = (len: number, r: number, m: Material, x: number, y: number, z: number): Mesh => {
    const l = mesh(CYL, m, r * 2, len, r * 2, x, y, z);
    l.rotation.z = Math.PI / 2;
    return l;
  };

  const torso = new Group();
  torso.add(log(1.7, 0.42, bark, 0, 1.0, 0));
  torso.add(log(1.2, 0.4, darkBark, 0.2, 1.08, 0.12));
  torso.add(log(1.0, 0.34, darkBark, -0.25, 1.1, -0.15));
  torso.add(ell(moss, 0.7, 0.2, 0.6, 0.1, 1.42, 0.05));
  torso.add(ell(moss, 0.4, 0.15, 0.4, -0.5, 1.38, -0.12));
  for (let i = 0; i < 8; i++) {
    const s = mesh(CONE, darkBark, 0.1, 0.55 + (i % 3) * 0.25, 0.1, -0.7 + i * 0.22, 1.62, ((i % 2) - 0.5) * 0.45);
    s.rotation.z = ((i % 3) - 1) * 0.35;
    torso.add(s);
  }
  body.add(torso);
  gibs.push({ obj: torso, kind: 'torso' });

  const legs: Group[] = [];
  for (const [x, z] of [[0.65, 0.3], [0.65, -0.3], [-0.65, 0.3], [-0.65, -0.3]] as const) {
    const pivot = new Group();
    pivot.position.set(x, 0.78, z);
    pivot.add(mesh(taper(0.15, 0.1, 0.8), darkBark, 1, 1, 1, 0, -0.4, 0));
    pivot.add(mesh(CONE, darkBark, 0.07, 0.3, 0.07, 0.07, -0.55, 0).rotateZ(-1.0));
    body.add(pivot);
    legs.push(pivot);
    gibs.push({ obj: pivot, kind: 'limb' });
  }

  const head = new Group();
  head.position.set(1.35, 1.5, 0);
  head.add(ell(bark, 0.75, 0.62, 0.7, 0, 0, 0));
  head.add(ell(darkBark, 0.55, 0.3, 0.5, 0.5, -0.12, 0));
  const jaw = ell(darkBark, 0.5, 0.14, 0.44, 0.5, -0.3, 0);
  head.add(jaw);
  const tooth = std(0xf2ead0, 0.35);
  for (let i = 0; i < 4; i++) {
    for (const z of [0.15, -0.15]) head.add(mesh(CONE, tooth, 0.06, 0.15, 0.06, 0.34 + i * 0.1, -0.22, z * (1 + i * 0.1)).rotateZ(Math.PI));
  }
  const eyes: MeshBasicMaterial[] = [];
  for (const z of [0.26, -0.26]) {
    const eye = glowMaterial(0x7dff6b, 2.6);
    eyes.push(eye);
    head.add(ell(eye, 0.14, 0.12, 0.12, 0.28, 0.14, z));
  }
  for (const z of [0.25, -0.25]) head.add(mesh(CONE, darkBark, 0.18, 0.45, 0.16, -0.12, 0.5, z).rotateX(-z * 0.5));
  body.add(head);
  gibs.push({ obj: head, kind: 'head' });

  const tail = new Group();
  tail.position.set(-0.95, 1.2, 0);
  tail.add(log(0.9, 0.09, darkBark, -0.4, 0.1, 0));
  tail.add(ell(moss, 0.3, 0.12, 0.3, -0.85, 0.12, 0));
  body.add(tail);
  gibs.push({ obj: tail, kind: 'tail' });

  root.scale.setScalar(1.15);
  return { root, bodyMaterials, eyeMaterials: eyes, legs, wings: [], head, tail, body, hover: 0, baseEyeColors: eyes.map((m) => m.color.clone()), gibs, blood: null };
}

/** Discord: a mismatched chimera. Built from a wavy chain of segments. */
function buildDiscord(): CreatureRig {
  const root = new Group();
  const body = new Group();
  root.add(body);
  const fur = std(0x9a6a3a, 0.9);
  const scales = std(0x5f8a3a, 0.35, 0.2);
  const belly = std(0xe8d6a0, 0.7);
  const bodyMaterials = [fur, scales, belly];
  const gibs: GibPart[] = [];
  const segments: Mesh[] = [];
  for (let i = 0; i < 9; i++) {
    const s = ell(i % 2 ? fur : scales, 1.7 - i * 0.12, 1.5 - i * 0.1, 1.5 - i * 0.1, -i * 0.95, 1.8, 0);
    body.add(s);
    segments.push(s);
    gibs.push({ obj: s, kind: 'torso' });
  }
  body.userData.segments = segments;

  const head = new Group();
  head.position.set(0.8, 2.7, 0);
  head.add(ell(std(0xb08050, 0.85), 1.5, 1.3, 1.4, 0, 0, 0));
  head.add(ell(std(0xb08050, 0.85), 0.9, 0.6, 0.9, 0.7, -0.3, 0));
  head.add(mesh(CONE, std(0x3a2a1a, 0.9), 0.3, 0.7, 0.3, 0.2, -0.95, 0).rotateZ(Math.PI));
  const teeth = std(0xfff6dc, 0.3);
  for (let i = 0; i < 5; i++) head.add(mesh(CONE, teeth, 0.1, 0.25, 0.1, 0.45 + i * 0.1, -0.52, -0.3 + i * 0.15).rotateZ(Math.PI));
  const eyes: MeshBasicMaterial[] = [];
  const e1 = glowMaterial(0xff2b2b, 2.6);
  const e2 = glowMaterial(0xffe14d, 2.6);
  eyes.push(e1, e2);
  head.add(ell(e1, 0.3, 0.45, 0.3, 0.62, 0.2, 0.42));
  head.add(ell(e2, 0.22, 0.28, 0.22, 0.62, 0.25, -0.42));
  const boneMat = std(0xe8e0c0, 0.5);
  for (const z of [0.55, -0.55]) {
    const horn = mesh(CONE, boneMat, 0.32, 1.2, 0.32, -0.1, 1.0, z);
    horn.rotation.x = z > 0 ? -0.45 : 0.45;
    head.add(horn);
  }
  head.add(mesh(CONE, std(0x5a3a1a, 0.8), 0.14, 1.3, 0.14, 0.1, 1.1, 0).rotateZ(0.5));
  body.add(head);
  gibs.push({ obj: head, kind: 'head' });

  const wings: Group[] = [];
  for (const [z, color, op] of [[1, 0x7a2bd1, 0.8], [-1, 0xf4f0ff, 0.95]] as const) {
    const wing = new Group();
    wing.position.set(-1.2, 2.7, 0.9 * z);
    const wmat = new MeshStandardMaterial({ color, roughness: 0.6, side: DoubleSide, transparent: true, opacity: op });
    const blade = insectWing(2.6, 1.4, wmat);
    blade.rotation.y = z > 0 ? -1.85 : 1.85;
    wing.add(blade);
    body.add(wing);
    wings.push(wing);
    gibs.push({ obj: wing, kind: 'wing' });
  }
  // mismatched arms: eagle talon + lion paw
  for (const [z, c] of [[1, 0xd9b36a], [-1, 0xc98a3a]] as const) {
    const arm = new Group();
    arm.position.set(0.2, 1.7, 1.0 * z);
    arm.add(mesh(taper(0.22, 0.17, 1.4), std(c, 0.85), 1, 1, 1, 0, 0, 0.55 * z).rotateX(Math.PI / 2));
    for (let k = -1; k <= 1; k++) arm.add(mesh(CONE, std(0xfff8ec, 0.3), 0.12, 0.45, 0.12, 0.12 * k, 0, 1.4 * z).rotateX((Math.PI / 2) * z));
    body.add(arm);
    gibs.push({ obj: arm, kind: 'limb' });
  }
  root.scale.setScalar(1.25);
  return { root, bodyMaterials, eyeMaterials: eyes, legs: [], wings, head, tail: null, body, hover: 0.8, baseEyeColors: eyes.map((m) => m.color.clone()), gibs, blood: 0x6b3a1e };
}

/** Ursa Minor: a hulking star-bear, slate-blue fur with a constellation glowing along its back. */
function buildUrsa(): CreatureRig {
  const root = new Group();
  const body = new Group();
  root.add(body);
  const fur = std(0x5d6d8e, 0.9);
  const furDark = std(0x3b4660, 0.9);
  const muzzleMat = std(0x8a7a66, 0.85);
  const claw = std(0xe8e0c8, 0.4);
  const bodyMaterials = [fur, furDark];
  const gibs: GibPart[] = [];

  const torso = new Group();
  torso.add(outlined(ell(fur, 2.7, 1.9, 1.9, 0, 1.55, 0)));
  torso.add(ell(furDark, 1.5, 1.3, 1.7, 0.7, 1.95, 0)); // shoulder hump
  // the constellation: a little dipper of glowing stars along the spine
  const starMat = glowMaterial(0xffe9a0, 2.2);
  const dipper: Array<[number, number, number]> = [[-0.9, 2.52, 0.0], [-0.4, 2.68, 0.15], [0.1, 2.8, -0.1], [0.6, 2.92, 0.1], [1.0, 2.7, 0.45], [1.25, 2.3, 0.7], [0.75, 2.35, 0.75]];
  for (const [x, y, z] of dipper) torso.add(ell(starMat, 0.17, 0.17, 0.17, x, y, z));
  body.add(torso);
  gibs.push({ obj: torso, kind: 'torso' });

  const legs: Group[] = [];
  for (const [x, z] of [[0.95, 0.65], [0.95, -0.65], [-0.95, 0.65], [-0.95, -0.65]] as const) {
    const pivot = new Group();
    pivot.position.set(x, 1.05, z);
    pivot.add(outlined(mesh(taper(0.42, 0.34, 1.1), furDark, 1, 1, 1, 0, -0.5, 0)));
    pivot.add(ell(furDark, 0.85, 0.35, 0.7, 0.1, -1.05, 0));
    for (const dz of [-0.2, 0, 0.2]) pivot.add(mesh(CONE, claw, 0.09, 0.3, 0.09, 0.5, -1.1, dz).rotateZ(-Math.PI / 2));
    body.add(pivot);
    legs.push(pivot);
    gibs.push({ obj: pivot, kind: 'limb' });
  }

  const head = new Group();
  head.position.set(2.15, 1.9, 0);
  head.add(outlined(ell(fur, 1.15, 1.0, 1.05, 0, 0, 0)));
  head.add(ell(muzzleMat, 0.75, 0.5, 0.6, 0.6, -0.2, 0));
  head.add(ell(std(0x1a1512, 0.5), 0.2, 0.15, 0.22, 0.95, -0.1, 0));
  for (const z of [0.42, -0.42]) head.add(ell(furDark, 0.32, 0.32, 0.2, -0.2, 0.52, z));
  const eyes: MeshBasicMaterial[] = [];
  for (const z of [0.28, -0.28]) {
    const eye = glowMaterial(0xff9a2a, 2.4);
    eyes.push(eye);
    head.add(ell(eye, 0.12, 0.1, 0.1, 0.45, 0.14, z));
  }
  const tooth = std(0xf2ead0, 0.35);
  for (const z of [0.18, -0.18]) head.add(mesh(CONE, tooth, 0.08, 0.2, 0.08, 0.78, -0.45, z).rotateZ(Math.PI));
  body.add(head);
  gibs.push({ obj: head, kind: 'head' });

  const tail = new Group();
  tail.position.set(-1.9, 1.7, 0);
  tail.add(ell(furDark, 0.45, 0.4, 0.4, -0.15, 0, 0));
  body.add(tail);
  gibs.push({ obj: tail, kind: 'tail' });

  root.scale.setScalar(1.25);
  return { root, bodyMaterials, eyeMaterials: eyes, legs, wings: [], head, tail, body, hover: 0, baseEyeColors: eyes.map((m) => m.color.clone()), gibs, blood: 0x8a1018 };
}

/** Parasprite bomber: a rust-coloured scrapper with a glowing blast sac strapped to its back. */
function buildBomber(): CreatureRig {
  const rig = buildPony({
    coat: 0x6e3a26, coatRough: 0.55, mane: [0xe8792b, 0xb84a1c], maneStyle: 'spiky', eyes: 0xffb030, glowEyes: true,
    wings: { color: 0xffd08a, opacity: 0.55 }, scale: 0.9, hover: 0.3, slim: true, fangs: true, hoof: 0x24150e, blood: 0xb3131f,
  });
  const sacMat = glowMaterial(0xff7a1f, 1.9);
  const sac = new Group();
  sac.add(ell(sacMat, 0.62, 0.55, 0.62, -0.05, 1.62, 0));
  sac.add(mesh(new TorusGeometry(0.3, 0.05, 8, 20), std(0x2a1a12, 0.6), 1, 1, 1, -0.05, 1.5, 0).rotateX(Math.PI / 2));
  for (const z of [0.3, -0.3]) sac.add(mesh(CYL, std(0x2a1a12, 0.6), 0.07, 0.9, 0.07, -0.05, 1.2, z).rotateZ(0.3));
  rig.body.add(sac);
  rig.gibs.push({ obj: sac, kind: 'torso' });
  return rig;
}

/** Corrupted Royal Guard: white-and-gold armoured pony with a big round shield held in front. */
function buildGuard(): CreatureRig {
  const rig = buildPony({
    coat: 0xdad3c4, coatRough: 0.5, mane: [0x8a1020, 0x5a0a14], eyes: 0xff3a2a, glowEyes: true, horn: undefined,
    scale: 1.1, hoof: 0x3a2a14, blood: 0xb3131f,
  });
  const gold = std(0xd8a838, 0.3, 0.85);
  const goldDark = std(0xa07a20, 0.4, 0.8);
  // breastplate and helmet
  const plate = new Mesh(barrel(0.7, (t) => 0.5 * Math.pow(Math.max(0, 1 - (2 * t - 1) ** 6), 0.5)), gold);
  plate.scale.set(1, 1.08, 0.92);
  plate.position.set(0.32, 1.0, 0);
  rig.body.add(plate);
  rig.gibs.push({ obj: plate, kind: 'torso' });
  const helm = new Group();
  helm.add(ell(gold, 0.74, 0.5, 0.66, 0.05, 0.22, 0));
  helm.add(mesh(CONE, std(0x8a1020, 0.7), 0.12, 0.5, 0.3, -0.05, 0.62, 0)); // plume
  helm.position.set(0, 0, 0);
  rig.head!.add(helm);
  // the shield
  const shield = new Group();
  shield.add(mesh(CYL, gold, 1.5, 0.12, 1.5, 0, 0, 0).rotateZ(Math.PI / 2));
  shield.add(mesh(CYL, goldDark, 1.1, 0.16, 1.1, 0.03, 0, 0).rotateZ(Math.PI / 2));
  shield.add(ell(gold, 0.3, 0.3, 0.3, 0.12, 0, 0));
  shield.add(mesh(new TorusGeometry(0.75, 0.05, 8, 30), goldDark, 1, 1, 1, 0.02, 0, 0).rotateY(Math.PI / 2));
  shield.position.set(1.55, 1.25, 0);
  rig.body.add(shield);
  rig.gibs.push({ obj: shield, kind: 'limb' });
  return rig;
}

/** Changeling sniper: a dark, lean changeling carrying a long crystal rifle with a red lens. */
function buildSniper(): CreatureRig {
  const rig = buildPony({
    coat: 0x1f2a30, coatRough: 0.4, coatMetal: 0.3, mane: [0x7a1c26, 0x4a1018], maneStyle: 'spiky', eyes: 0xff3a2a, glowEyes: true,
    horn: 0x120c0c, jaggedHorn: true, wings: { color: 0x6a8a90, opacity: 0.4 }, scale: 1.08, hover: 0.22, slim: true, holes: true, fangs: true,
    hoof: 0x14181c, blood: 0xb3131f,
  });
  (rig.bodyMaterials[0] as MeshStandardMaterial).emissive.setHex(0x1a0808);
  // visor and rifle
  const lens = glowMaterial(0xff2a1a, 2.6);
  rig.head!.add(mesh(BOX, lens, 0.12, 0.1, 0.62, 0.42, 0.14, 0));
  const rifle = new Group();
  rifle.add(mesh(CYL, std(0x1a1d22, 0.3, 0.8), 0.1, 2.3, 0.1).rotateZ(Math.PI / 2));
  rifle.add(mesh(BOX, std(0x2a2118, 0.6), 0.7, 0.18, 0.16, -0.7, -0.05, 0));
  rifle.add(ell(lens, 0.17, 0.17, 0.17, 1.2, 0, 0));
  rifle.position.set(1.1, 1.55, 0.42);
  rig.body.add(rifle);
  rig.gibs.push({ obj: rifle, kind: 'limb' });
  return rig;
}

/** Windigo: a pale, frosty pony spirit with an icicle crown and glowing white eyes. */
function buildWindigo(): CreatureRig {
  const rig = buildPony({
    coat: 0xcfeaf7, coatRough: 0.3, coatMetal: 0.1, mane: [0xf2fdff, 0xa9dcf5, 0x6fb8e8], maneStyle: 'spiky', eyes: 0xf0fcff, glowEyes: true,
    scale: 1.1, hover: 0.3, slim: true, fangs: true, hoof: 0x8fc4dc, blood: 0x9fd8ff,
  });
  (rig.bodyMaterials[0] as MeshStandardMaterial).emissive.setHex(0x1c3a52);
  const ice = new MeshStandardMaterial({ color: 0xdff6ff, roughness: 0.1, metalness: 0.1, emissive: new Color(0x4aa8e0), emissiveIntensity: 0.5 });
  for (let i = 0; i < 5; i++) {
    const spike = mesh(CONE, ice, 0.13, 0.55 + (i % 2) * 0.3, 0.13, -0.1 + i * 0.1, 0.62, (i - 2) * 0.17);
    spike.rotation.z = (i - 2) * 0.14;
    rig.head!.add(spike);
  }
  const mist = new Group();
  for (let i = 0; i < 4; i++) mist.add(ell(std(0xdff6ff, 1), 0.7 - i * 0.12, 0.25, 0.5, -1.1 - i * 0.55, 0.55 - i * 0.05, 0));
  rig.body.add(mist);
  rig.gibs.push({ obj: mist, kind: 'tail' });
  return rig;
}

/** Changeling medic: pale and pink with a white satchel and red crosses on its flanks. */
function buildMedic(): CreatureRig {
  const rig = buildPony({
    coat: 0xc7d6d2, coatRough: 0.45, coatMetal: 0.15, mane: [0xf29aa8, 0xd96d83], maneStyle: 'spiky', eyes: 0x7dff9a, glowEyes: true,
    horn: 0x2a3a30, jaggedHorn: true, wings: { color: 0xbff5e0, opacity: 0.5 }, scale: 1.05, hover: 0.26, slim: true, holes: true, fangs: false,
    hoof: 0x2a3030, blood: 0xb3131f,
  });
  const red = std(0xd4202c, 0.5);
  const white = std(0xf4f0e6, 0.6);
  const cross = (x: number, y: number, z: number, s: number): Group => {
    const g = new Group();
    g.add(mesh(BOX, red, 0.5 * s, 0.14 * s, 0.03), mesh(BOX, red, 0.14 * s, 0.5 * s, 0.03));
    g.position.set(x, y, z);
    return g;
  };
  const bag = new Group();
  bag.add(outlined(mesh(BOX, white, 0.7, 0.55, 0.9, 0, 0, 0)));
  bag.add(cross(0, 0, 0.46, 1), cross(0, 0, -0.46, 1));
  bag.position.set(0, 1.78, 0);
  rig.body.add(bag);
  rig.gibs.push({ obj: bag, kind: 'torso' });
  const heal = glowMaterial(0x7dff9a, 1.8);
  rig.head!.add(ell(heal, 0.12, 0.12, 0.12, 0.2, 0.75, 0));
  return rig;
}

/** Pit Boss "Brass Knuckles": a huge earth pony bouncer in a waistcoat and bowler, brass knuckles glowing. */
function buildPitBoss(): CreatureRig {
  const rig = buildPony({
    coat: 0x6a5240, coatRough: 0.75, mane: [0x1c1410, 0x3a2a20], eyes: 0x2a1a0a, vest: true, hat: true,
    scale: 1.9, hoof: 0x1a120c, blood: 0xb3131f,
  });
  const brass = glowMaterial(0xffc857, 1.6);
  for (const z of [0.45, -0.45]) rig.body.add(mesh(new TorusGeometry(0.16, 0.06, 6, 14), brass, 1, 1, 1, 1.0, 0.35, z).rotateY(Math.PI / 2));
  const cigar = new Group();
  cigar.add(mesh(CYL, std(0x5a3418, 0.8), 0.07, 0.5, 0.07, 0, 0, 0).rotateZ(Math.PI / 2));
  cigar.add(ell(glowMaterial(0xff6a2a, 2.2), 0.08, 0.08, 0.08, 0.27, 0, 0));
  cigar.position.set(0.9, 0.0, 0.2);
  rig.head?.add(cigar);
  return rig;
}

/** The One-Armed Bandit: a crimson slot cabinet on four stubby legs, three glowing reels for a face. */
function buildBandit(): CreatureRig {
  const root = new Group();
  const body = new Group();
  root.add(body);
  const cab = std(0x8a1424, 0.45, 0.2);
  const cabDark = std(0x4a0a12, 0.6, 0.2);
  const brass = std(0xd8a838, 0.3, 0.85);
  const bodyMaterials = [cab, cabDark, brass];
  const gibs: GibPart[] = [];
  const torso = new Group();
  torso.add(outlined(mesh(BOX, cab, 1.6, 2.6, 2.4, 0, 2.1, 0)));
  torso.add(mesh(BOX, brass, 1.7, 0.18, 2.5, 0, 3.45, 0));
  torso.add(outlined(mesh(BOX, cabDark, 1.3, 0.7, 2.2, 0, 3.85, 0))); // marquee
  const bulbs = glowMaterial(0xfff1b0, 2.2);
  for (let i = 0; i < 5; i++) torso.add(ell(bulbs, 0.12, 0.12, 0.12, 0.68, 3.85, -0.8 + i * 0.4));
  // the reels: the face of the machine, looking forward (+x)
  const reelColors = [0xd4202c, 0x2f86b8, 0xf0b323];
  const eyes: MeshBasicMaterial[] = [];
  reelColors.forEach((c, i) => {
    const z = (i - 1) * 0.7;
    torso.add(mesh(BOX, std(0xf4efe2, 0.5), 0.1, 0.9, 0.6, 0.81, 2.45, z));
    const sym = glowMaterial(c, 1.8);
    eyes.push(sym);
    torso.add(ell(sym, 0.08, 0.3, 0.3, 0.88, 2.45, z));
  });
  torso.add(mesh(BOX, brass, 0.14, 0.1, 2.1, 0.86, 1.85, 0)); // coin tray
  body.add(torso);
  gibs.push({ obj: torso, kind: 'torso' });
  // the one arm: a lever with a red ball on the right side
  const arm = new Group();
  arm.add(mesh(CYL, std(0xbfbfbf, 0.25, 0.9), 0.12, 1.6, 0.12, 0, 0.8, 0));
  arm.add(outlined(ell(std(0xc41a2a, 0.35), 0.42, 0.42, 0.42, 0, 1.65, 0)));
  arm.position.set(0, 2.6, 1.3);
  arm.rotation.x = -0.25;
  body.add(arm);
  gibs.push({ obj: arm, kind: 'limb' });
  const legs: Group[] = [];
  for (const [x, z] of [[0.55, 0.8], [0.55, -0.8], [-0.55, 0.8], [-0.55, -0.8]] as const) {
    const pivot = new Group();
    pivot.position.set(x, 0.85, z);
    pivot.add(outlined(mesh(taper(0.22, 0.28, 0.85), brass, 1, 1, 1, 0, -0.4, 0)));
    pivot.add(ell(cabDark, 0.5, 0.2, 0.42, 0.08, -0.82, 0));
    body.add(pivot);
    legs.push(pivot);
    gibs.push({ obj: pivot, kind: 'limb' });
  }
  root.scale.setScalar(1.35);
  return {
    root, bodyMaterials, eyeMaterials: eyes, legs, wings: [], head: null, tail: null, body, hover: 0,
    baseEyeColors: eyes.map((m) => m.color.clone()), gibs, blood: null,
  };
}

/** Queen Chrysalis (and her mirror images): a tall changeling queen with a jagged crown and torn wings. */
function buildChrysalis(): CreatureRig {
  const rig = buildPony({
    coat: 0x1a2026, coatRough: 0.35, coatMetal: 0.35, mane: [0x3fd0b8, 0x2a9a8a, 0x1f6a60], maneStyle: 'spiky',
    eyes: 0x7dff6b, glowEyes: true, horn: 0x101a16, jaggedHorn: true, wings: { color: 0x7de8d0, opacity: 0.55 },
    scale: 1.7, hover: 0.35, slim: true, holes: true, fangs: true, hoof: 0x0e1214, blood: 0x3fbf6a,
  });
  const crown = new Group();
  const black = std(0x0c1012, 0.3, 0.6);
  for (let i = 0; i < 5; i++) {
    const a = (i / 4 - 0.5) * 1.6;
    crown.add(mesh(CONE, black, 0.12, 0.55 + (i === 2 ? 0.25 : 0), 0.12, Math.sin(a) * 0.05, 0.55, Math.sin(a) * 0.3).rotateX(a * 0.4));
  }
  crown.add(ell(glowMaterial(0x3fd0b8, 2), 0.12, 0.12, 0.12, 0.05, 0.62, 0));
  rig.head?.add(crown);
  return rig;
}

/**
 * Postmare Parcel, more battered after every floor: 1 bandaged head, 2 an arm sling and a dark
 * bruise, 3 an eye patch and a ragged wing, 4 nothing but bones (with glowing red pin-point eyes).
 */
function buildPostmare(wear: number): CreatureRig {
  if (wear >= 4) {
    const rig = buildPony({
      coat: 0xe8e2cc, coatRough: 0.9, mane: [0xd8d0b8], eyes: 0xff2a2a, glowEyes: true, wings: { color: 0xd8d0b8, opacity: 0.35 },
      scale: 1.0, slim: true, holes: true, hoof: 0xd8d0b8, blood: null,
    });
    const dark = std(0x1a1410, 0.9);
    for (let i = 0; i < 5; i++) rig.body.add(mesh(BOX, dark, 0.08, 0.5, 0.95, -0.3 + i * 0.2, 1.05, 0)); // ribs
    return rig;
  }
  const rig = buildPony({
    coat: wear >= 3 ? 0xd8c8a0 : 0xefe0b8, coatRough: 0.7, mane: [0x9aa0a8, 0xc8ccd2], eyes: 0xd9a62a,
    wings: { color: 0xf8f0d8, opacity: wear >= 3 ? 0.6 : 1 }, hat: wear < 2, vest: true, scale: 1.0, hoof: 0x5a4a3a, blood: null,
  });
  const white = std(0xf4f0e8, 0.8);
  if (wear >= 1) rig.head?.add(mesh(new TorusGeometry(0.5, 0.09, 6, 18), white, 1, 1, 1, 0.05, 0.12, 0).rotateZ(Math.PI / 2 - 0.3));
  if (wear >= 2) {
    rig.body.add(mesh(new TorusGeometry(0.45, 0.08, 6, 18), white, 1, 1, 1, 0.55, 1.2, 0.25).rotateX(0.6));
    rig.head?.add(ell(std(0x6a3a7a, 0.8), 0.18, 0.14, 0.1, 0.28, 0.06, 0.28)); // bruise
  }
  if (wear >= 3) rig.head?.add(ell(std(0x111111, 0.6), 0.16, 0.2, 0.08, 0.3, 0.07, 0.29)); // eye patch
  return rig;
}

export function buildEnemy(id: EnemyId, variant = 0): CreatureRig {
  switch (id) {
    case 'pitBoss': return buildPitBoss();
    case 'bandit': return buildBandit();
    case 'chrysalis': case 'decoy': return buildChrysalis();
    case 'postmare': return buildPostmare(variant);
    case 'guard': return buildGuard();
    case 'bomber': return buildBomber();
    case 'ursa': return buildUrsa();
    case 'sniper': return buildSniper();
    case 'windigo': return buildWindigo();
    case 'medic': return buildMedic();
    case 'drone': return buildChangeling(false);
    case 'mage': return buildChangeling(true);
    case 'wolf': return buildWolf();
    case 'pinata': return buildPinata(false);
    case 'goldPinata': return buildPinata(true);
    case 'discord': return buildDiscord();
  }
}

/** The weapon floating beside the player's horn (held by magic). */
export function buildWeaponModel(id: WeaponId): Group {
  const g = new Group();
  const steel = std(0x4a4d55, 0.3, 0.9);
  const wood = std(0x6b3f1f, 0.6);
  const brass = std(0xc79a3a, 0.28, 0.9);
  const along = (m: Mesh): Mesh => { m.rotation.z = Math.PI / 2; return m; };
  switch (id) {
    case 'horn': {
      g.add(mesh(SPH, glowMaterial(0x8de8ff, 2.2), 0.3, 0.3, 0.3));
      g.add(mesh(new TorusGeometry(0.28, 0.018, 6, 24), glowMaterial(0xffffff, 2), 1, 1, 1).rotateX(1.2));
      g.add(mesh(new TorusGeometry(0.34, 0.012, 6, 24), glowMaterial(0x8de8ff, 1.6), 1, 1, 1).rotateY(1.0));
      break;
    }
    case 'shotgun':
      g.add(along(mesh(CYL, steel, 0.075, 1.0, 0.075, 0.35, 0.05, 0.065)));
      g.add(along(mesh(CYL, steel, 0.075, 1.0, 0.075, 0.35, 0.05, -0.065)));
      g.add(mesh(BOX, brass, 0.14, 0.14, 0.24, -0.12, 0.02, 0));
      g.add(mesh(BOX, wood, 0.5, 0.17, 0.16, -0.42, -0.04, 0).rotateZ(0.2));
      g.add(mesh(BOX, wood, 0.3, 0.1, 0.18, 0.2, -0.04, 0));
      break;
    case 'smg':
      g.add(mesh(BOX, std(0x26282d, 0.4, 0.6), 0.85, 0.2, 0.17, 0, 0, 0));
      g.add(along(mesh(CYL, steel, 0.08, 0.5, 0.08, 0.6, 0.02, 0)));
      g.add(mesh(CYL, std(0x303338, 0.4, 0.7), 0.3, 0.1, 0.3, 0.05, -0.22, 0));
      g.add(mesh(BOX, wood, 0.16, 0.3, 0.14, -0.3, -0.2, 0).rotateZ(0.25));
      g.add(mesh(BOX, std(0x2a2c30, 0.5, 0.5), 0.35, 0.05, 0.05, -0.55, 0.06, 0));
      break;
    case 'cannon': {
      const body = std(0xd23a5a, 0.4, 0.15);
      g.add(along(mesh(taper(0.2, 0.3, 1.0), body, 1, 1, 1, 0.15, 0, 0)));
      g.add(along(mesh(new TorusGeometry(0.22, 0.05, 8, 20), std(0xffe14d, 0.3, 0.4), 1, 1, 1, 0.6, 0, 0)).rotateY(Math.PI / 2));
      g.add(mesh(SPH, std(0xffe14d, 0.4, 0.3), 0.3, 0.3, 0.3, -0.4, 0, 0));
      for (let i = 0; i < 3; i++) g.add(along(mesh(CYL, std(i % 2 ? 0x4dd2ff : 0xffffff, 0.5), 0.5, 0.18, 0.5, 0.0 + i * 0.25, 0, 0)).rotateY(Math.PI / 2));
      break;
    }
    case 'shoe': {
      const shoe = new Mesh(new TorusGeometry(0.34, 0.09, 10, 20, Math.PI * 1.5), brass);
      shoe.rotation.set(Math.PI / 2, 0, Math.PI * 0.25);
      g.add(shoe);
      for (let i = 0; i < 5; i++) {
        const a = Math.PI * 0.25 + 0.25 + i * 0.7;
        g.add(mesh(CYL, std(0x2a2a2a, 0.5, 0.7), 0.06, 0.2, 0.06, Math.cos(a) * 0.34, 0.06, -Math.sin(a) * 0.34));
      }
      break;
    }
  }
  return g;
}

/** Applies walking / flying / telegraph animation to a rig. */
export function animateRig(
  rig: CreatureRig, t: number, speed: number, walkPhase: number, flash: number, glow: number, attackPulse: number,
): void {
  const k = Math.min(1, speed / 6);
  rig.legs.forEach((leg, i) => {
    leg.rotation.z = Math.sin(walkPhase + (i % 2 === 0 ? 0 : Math.PI) + (i >= 2 ? Math.PI * 0.5 : 0)) * 0.8 * k;
  });
  rig.body.position.y = rig.hover + Math.abs(Math.sin(walkPhase)) * 0.07 * k + (rig.hover > 0 ? Math.sin(t * 5 + walkPhase) * 0.08 : 0);
  rig.wings.forEach((w, i) => {
    w.rotation.x = Math.sin(t * 38 + i) * 0.5 * (i === 0 ? 1 : -1) * (rig.hover > 0.5 ? 0.25 : 1);
  });
  if (rig.tail) rig.tail.rotation.y = Math.sin(t * 6 + walkPhase) * 0.35;
  if (rig.head) rig.head.rotation.z = Math.sin(t * 2 + walkPhase * 0.5) * 0.05 - attackPulse * 0.25;
  if (rig.orbs) rig.orbs.rotation.y = t * 2.2;
  const segments = rig.body.userData.segments as Mesh[] | undefined;
  if (segments) {
    segments.forEach((s, i) => {
      s.position.z = Math.sin(t * 2.2 + i * 0.7) * 0.7;
      s.position.y = 1.8 + Math.sin(t * 1.6 + i * 0.5) * 0.35;
    });
  }
  for (const m of rig.bodyMaterials) m.emissive.setScalar(flash);
  rig.eyeMaterials.forEach((m, i) => {
    m.color.copy(rig.baseEyeColors[i]!).multiplyScalar(1 + glow * 1.6);
    if (glow > 0.5) m.color.lerp(ALERT_COLOR, glow * 0.5);
  });
}
