/**
 * Procedural low-poly models (no asset files). Everything is built from boxes,
 * cones and cylinders. Creatures face +X in local space; the scene rotates them.
 */
import {
  BoxGeometry, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  SphereGeometry, TorusGeometry,
} from 'three';
import type { EnemyId } from '../../domain/content/enemies';
import type { WeaponId } from '../../domain/content/weapons';

const ALERT_COLOR = new Color(3, 0.4, 0.3);
const box = new BoxGeometry(1, 1, 1);
const cone = new ConeGeometry(0.5, 1, 4);
const sphere = new SphereGeometry(0.5, 10, 8);
const cyl = new CylinderGeometry(0.5, 0.5, 1, 10);

/** A bright, bloom-friendly colour (values above 1 glow after tone mapping is skipped). */
export const glowMaterial = (hex: number, intensity = 1.8): MeshBasicMaterial => {
  const m = new MeshBasicMaterial({ color: hex, toneMapped: false });
  m.color.multiplyScalar(intensity);
  return m;
};

const lambert = (hex: number): MeshLambertMaterial => new MeshLambertMaterial({ color: hex });

function part(geo: BufferGeometry, mat: MeshLambertMaterial | MeshBasicMaterial, sx: number, sy: number, sz: number, x = 0, y = 0, z = 0): Mesh {
  const m = new Mesh(geo, mat);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  return m;
}

/** Handles the animation code needs. */
export interface CreatureRig {
  readonly root: Group;
  /** Everything that should flash white when hit. */
  readonly bodyMaterials: MeshLambertMaterial[];
  readonly eyeMaterials: MeshBasicMaterial[];
  readonly legs: Group[];
  readonly wings: Group[];
  readonly head: Group | null;
  readonly tail: Group | null;
  readonly body: Group;
  /** Base y offset (flyers hover). */
  readonly hover: number;
  readonly baseEyeColors: Color[];
}

interface PonyOptions {
  coat: number;
  mane: number[];
  eyes: number;
  horn?: number;
  wings?: { color: number; opacity: number };
  scale?: number;
  stripes?: number[];
  hover?: number;
  cutie?: number;
}

/** The pony builder used by the player, changelings and piñatas. */
export function buildPony(o: PonyOptions): CreatureRig {
  const root = new Group();
  const body = new Group();
  root.add(body);
  const coat = lambert(o.coat);
  const bodyMaterials = [coat];

  body.add(part(box, coat, 1.3, 0.75, 0.7, 0, 0.95, 0));
  if (o.stripes) {
    o.stripes.forEach((c, i) => {
      const m = lambert(c);
      bodyMaterials.push(m);
      body.add(part(box, m, 0.2, 0.78, 0.74, -0.45 + i * 0.3, 0.95, 0));
    });
  }
  body.add(part(box, coat, 0.45, 0.55, 0.45, 0.62, 1.25, 0)); // neck

  // legs: pivot groups so they can swing
  const legs: Group[] = [];
  for (const [x, z] of [[0.48, 0.22], [0.48, -0.22], [-0.48, 0.22], [-0.48, -0.22]] as const) {
    const pivot = new Group();
    pivot.position.set(x, 0.62, z);
    pivot.add(part(box, coat, 0.22, 0.6, 0.22, 0, -0.3, 0));
    pivot.add(part(box, lambert(0x1a1a22), 0.25, 0.12, 0.25, 0, -0.62, 0));
    body.add(pivot);
    legs.push(pivot);
  }

  // head
  const head = new Group();
  head.position.set(0.95, 1.55, 0);
  head.add(part(box, coat, 0.62, 0.58, 0.6));
  head.add(part(box, coat, 0.3, 0.3, 0.42, 0.4, -0.12, 0));
  const eyeMats: MeshBasicMaterial[] = [];
  for (const z of [0.31, -0.31]) {
    const eye = glowMaterial(o.eyes, 2.2);
    eyeMats.push(eye);
    head.add(part(box, eye, 0.16, 0.22, 0.05, 0.2, 0.05, z));
  }
  for (const z of [0.18, -0.18]) head.add(part(cone, coat, 0.16, 0.3, 0.16, -0.05, 0.42, z));
  if (o.horn !== undefined) {
    const horn = part(cone, glowMaterial(o.horn, 2), 0.14, 0.62, 0.14, 0.18, 0.62, 0);
    horn.rotation.z = -0.35;
    head.add(horn);
  }
  // mane: coloured slabs along the back of the head and neck
  o.mane.forEach((c, i) => {
    const m = glowMaterial(c, 1.1);
    head.add(part(box, m, 0.2, 0.2, 0.34 - i * 0.03, -0.32 - i * 0.05, 0.18 - i * 0.18, 0));
  });
  body.add(head);

  // tail
  const tail = new Group();
  tail.position.set(-0.68, 1.1, 0);
  o.mane.forEach((c, i) => {
    tail.add(part(box, glowMaterial(c, 1.1), 0.5, 0.14, 0.14, -0.22 - i * 0.04, -0.12 * i, 0));
  });
  body.add(tail);

  // wings
  const wings: Group[] = [];
  if (o.wings) {
    for (const z of [1, -1]) {
      const wing = new Group();
      wing.position.set(-0.05, 1.3, 0.35 * z);
      const mat = new MeshBasicMaterial({
        color: o.wings.color, transparent: true, opacity: o.wings.opacity, side: DoubleSide, toneMapped: false,
      });
      mat.color.multiplyScalar(1.6);
      wing.add(part(box, mat, 0.9, 0.04, 0.9, -0.2, 0, 0.45 * z));
      wing.add(part(box, mat, 0.6, 0.04, 0.7, -0.6, 0, 0.35 * z));
      body.add(wing);
      wings.push(wing);
    }
  }

  // cutie mark
  if (o.cutie !== undefined) {
    const mark = glowMaterial(o.cutie, 2);
    for (const z of [0.36, -0.36]) body.add(part(box, mark, 0.2, 0.2, 0.03, -0.15, 0.95, z));
  }

  root.scale.setScalar(o.scale ?? 1);
  return {
    root, bodyMaterials, eyeMaterials: eyeMats, legs, wings, head, tail, body,
    hover: o.hover ?? 0, baseEyeColors: eyeMats.map((m) => m.color.clone()),
  };
}

export function buildPlayer(): CreatureRig {
  return buildPony({
    coat: 0xb35cf2, mane: [0xff2b6b, 0xff9a2b, 0xffe14d, 0x4dff88, 0x19c3ff, 0x8a5cff],
    eyes: 0x19f3ff, horn: 0x7ffcff, cutie: 0xffe14d, scale: 1.05,
  });
}

function buildChangeling(mage: boolean): CreatureRig {
  const rig = buildPony({
    coat: mage ? 0x1a1030 : 0x0d0b12,
    mane: mage ? [0x7dff6b, 0x2fd06a, 0x1a8f4a] : [0x1f6a58, 0x2fd0a0],
    eyes: mage ? 0xb4ff4d : 0x7dff6b,
    horn: mage ? 0xb4ff4d : 0x2a8a6a,
    wings: { color: 0x7dffe0, opacity: 0.45 },
    scale: mage ? 1.2 : 1,
    hover: 0.25,
  });
  // chitinous "holes": bright dots on the legs
  for (const leg of rig.legs) {
    leg.add(part(box, glowMaterial(0x2fd0a0, 0.9), 0.1, 0.1, 0.24, 0, -0.2, 0));
  }
  return rig;
}

function buildPinata(gold: boolean): CreatureRig {
  const stripes = gold ? [0xffd23f, 0xfff08a, 0xffd23f] : [0xff4dc3, 0x4dd2ff, 0xffe14d];
  const rig = buildPony({
    coat: gold ? 0xffc21f : 0xff8ad8, mane: gold ? [0xffffff, 0xffe14d] : [0x4dff88, 0xffe14d, 0xff4d6b],
    eyes: 0xffffff, stripes, scale: gold ? 1.15 : 1.05, hover: 0.1,
  });
  if (gold) for (const m of rig.bodyMaterials) m.emissive.setHex(0x553300);
  return rig;
}

function buildWolf(): CreatureRig {
  const root = new Group();
  const body = new Group();
  root.add(body);
  const wood = lambert(0x6b4423);
  const dark = lambert(0x3e2814);
  const bodyMaterials = [wood, dark];
  body.add(part(box, wood, 1.7, 0.8, 0.8, 0, 1.0, 0));
  body.add(part(box, dark, 1.0, 0.9, 0.9, 0.3, 1.05, 0));
  body.add(part(box, wood, 0.5, 0.5, 0.5, 1.0, 1.2, 0));
  // sticks poking out of the back
  for (let i = 0; i < 7; i++) {
    const s = part(box, dark, 0.09, 0.7 + (i % 3) * 0.25, 0.09, -0.6 + i * 0.25, 1.6, ((i % 2) - 0.5) * 0.5);
    s.rotation.z = ((i % 3) - 1) * 0.35;
    body.add(s);
  }
  const legs: Group[] = [];
  for (const [x, z] of [[0.6, 0.3], [0.6, -0.3], [-0.6, 0.3], [-0.6, -0.3]] as const) {
    const pivot = new Group();
    pivot.position.set(x, 0.7, z);
    pivot.add(part(box, wood, 0.2, 0.8, 0.2, 0, -0.4, 0));
    body.add(pivot);
    legs.push(pivot);
  }
  const head = new Group();
  head.position.set(1.35, 1.45, 0);
  head.add(part(box, wood, 0.7, 0.6, 0.7));
  head.add(part(box, dark, 0.5, 0.3, 0.5, 0.5, -0.1, 0));
  head.add(part(box, lambert(0xfff2d0), 0.4, 0.08, 0.4, 0.55, -0.28, 0)); // teeth
  const eyes: MeshBasicMaterial[] = [];
  for (const z of [0.25, -0.25]) {
    const eye = glowMaterial(0x7dff6b, 2.4);
    eyes.push(eye);
    head.add(part(box, eye, 0.12, 0.14, 0.12, 0.3, 0.12, z));
  }
  for (const z of [0.25, -0.25]) head.add(part(cone, dark, 0.2, 0.4, 0.2, -0.1, 0.5, z));
  body.add(head);
  const tail = new Group();
  tail.position.set(-0.9, 1.2, 0);
  tail.add(part(box, wood, 0.7, 0.14, 0.14, -0.3, 0.1, 0));
  body.add(tail);
  root.scale.setScalar(1.15);
  return { root, bodyMaterials, eyeMaterials: eyes, legs, wings: [], head, tail, body, hover: 0, baseEyeColors: eyes.map((m) => m.color.clone()) };
}

/** Discord: a mismatched chimera. Built from a wavy chain of segments. */
function buildDiscord(): CreatureRig {
  const root = new Group();
  const body = new Group();
  root.add(body);
  const matA = lambert(0x9a6a3a);
  const matB = lambert(0x6d8b3a);
  const bodyMaterials = [matA, matB];
  const segments: Mesh[] = [];
  for (let i = 0; i < 9; i++) {
    const s = part(sphere, i % 2 ? matA : matB, 1.6 - i * 0.1, 1.5 - i * 0.1, 1.5 - i * 0.1, -i * 0.95, 1.8, 0);
    body.add(s);
    segments.push(s);
  }
  body.userData.segments = segments;
  const head = new Group();
  head.position.set(0.7, 2.6, 0);
  head.add(part(box, lambert(0xb08050), 1.5, 1.3, 1.4));
  head.add(part(box, lambert(0xfff2d0), 0.1, 0.35, 1.0, 0.76, -0.35, 0)); // grin teeth
  const eyes: MeshBasicMaterial[] = [];
  const e1 = glowMaterial(0xff2b2b, 2.4);
  const e2 = glowMaterial(0xffe14d, 2.4);
  eyes.push(e1, e2);
  head.add(part(box, e1, 0.12, 0.45, 0.35, 0.76, 0.2, 0.38));
  head.add(part(box, e2, 0.12, 0.3, 0.25, 0.76, 0.25, -0.38));
  for (const z of [0.5, -0.5]) {
    const horn = part(cone, lambert(0xe8e0c0), 0.3, 1.1, 0.3, 0, 1.0, z);
    horn.rotation.x = z > 0 ? -0.45 : 0.45;
    head.add(horn);
  }
  const antler = part(cone, lambert(0x5a3a1a), 0.14, 1.2, 0.14, 0.1, 1.1, 0);
  antler.rotation.z = 0.5;
  head.add(antler);
  body.add(head);

  const wings: Group[] = [];
  for (const [z, color] of [[1, 0x7a2bd1], [-1, 0xe8f0ff]] as const) {
    const wing = new Group();
    wing.position.set(-1.2, 2.6, 0.9 * z);
    const mat = new MeshBasicMaterial({ color, transparent: true, opacity: 0.75, side: DoubleSide, toneMapped: false });
    mat.color.multiplyScalar(1.3);
    wing.add(part(box, mat, 2.4, 0.06, 2.2, -0.4, 0, 1.2 * z));
    body.add(wing);
    wings.push(wing);
  }
  // mismatched arms: eagle claw + lion paw
  for (const [z, c] of [[1.1, 0xd9b36a], [-1.1, 0xc98a3a]] as const) {
    body.add(part(box, lambert(c), 0.35, 0.35, 1.3, 0.1, 1.6, z * 0.9));
    body.add(part(cone, lambert(0xffffff), 0.4, 0.6, 0.4, 0.2, 1.6, z * 1.6));
  }
  root.scale.setScalar(1.25);
  return { root, bodyMaterials, eyeMaterials: eyes, legs: [], wings, head, tail: null, body, hover: 0.8, baseEyeColors: eyes.map((m) => m.color.clone()) };
}

export function buildEnemy(id: EnemyId): CreatureRig {
  switch (id) {
    case 'drone': return buildChangeling(false);
    case 'mage': return buildChangeling(true);
    case 'wolf': return buildWolf();
    case 'pinata': return buildPinata(false);
    case 'goldPinata': return buildPinata(true);
    case 'discord': return buildDiscord();
  }
}

/** The floating weapon next to the player's horn. */
export function buildWeaponModel(id: WeaponId): Group {
  const g = new Group();
  switch (id) {
    case 'horn':
      g.add(part(box, glowMaterial(0x19f3ff, 2), 0.28, 0.28, 0.28));
      g.add(part(box, glowMaterial(0xffffff, 2), 0.12, 0.12, 0.5, 0.15, 0, 0));
      break;
    case 'shotgun':
      g.add(part(cyl, lambert(0x6b3a1a), 0.14, 1.0, 0.14, 0.3, 0, 0.1).rotateZ(Math.PI / 2));
      g.add(part(cyl, lambert(0x6b3a1a), 0.14, 1.0, 0.14, 0.3, 0, -0.1).rotateZ(Math.PI / 2));
      g.add(part(box, glowMaterial(0xff5a36, 1.6), 0.3, 0.3, 0.4, -0.2, 0, 0));
      break;
    case 'smg':
      g.add(part(box, lambert(0x2a2a3a), 0.9, 0.28, 0.28));
      for (let i = 0; i < 5; i++) g.add(part(box, glowMaterial([0xff2b6b, 0xff9a2b, 0xffe14d, 0x4dff88, 0x19c3ff][i]!, 1.8), 0.12, 0.3, 0.3, -0.3 + i * 0.16, 0, 0));
      break;
    case 'cannon':
      g.add(part(cyl, glowMaterial(0xff6ad5, 1.5), 0.5, 0.9, 0.5, 0.2, 0, 0).rotateZ(Math.PI / 2));
      g.add(part(sphere, glowMaterial(0xffe14d, 2), 0.35, 0.35, 0.35, 0.7, 0, 0));
      break;
    case 'shoe': {
      const shoe = new Mesh(new TorusGeometry(0.34, 0.1, 6, 12, Math.PI * 1.5), glowMaterial(0xffd23f, 2));
      shoe.rotation.set(Math.PI / 2, 0, Math.PI * 0.25);
      g.add(shoe);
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
    w.rotation.x = Math.sin(t * 38 + i) * 0.7 * (i === 0 ? 1 : -1);
  });
  if (rig.tail) rig.tail.rotation.z = Math.sin(t * 6 + walkPhase) * 0.25;
  if (rig.head) rig.head.rotation.z = Math.sin(t * 2 + walkPhase * 0.5) * 0.05 - attackPulse * 0.25;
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

