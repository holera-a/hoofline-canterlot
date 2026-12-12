import {
  BoxGeometry, CanvasTexture, ConeGeometry, CylinderGeometry, DoubleSide, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PlaneGeometry, SphereGeometry, SRGBColorSpace, TorusGeometry, type BufferGeometry, type Material,
} from 'three';
import { clutterFor, flyCount, hash01, roachCount, type ClutterItem } from '../../domain/content/homeClutter';
import { std } from './models';

/**
 * The 3D props of the cottage mess (bottles, pizza boxes, blood...). Everything is built from a few
 * shared geometries and materials, so even the wrecked home is cheap to draw. The layout comes from
 * `domain/content/homeClutter.ts` and is the same on every load.
 */

// ---------------------------------------------------------------- shared geometry and materials
const geo = {
  bottle: new CylinderGeometry(0.11, 0.12, 0.46, 10),
  neck: new CylinderGeometry(0.04, 0.07, 0.24, 8),
  cap: new CylinderGeometry(0.05, 0.05, 0.04, 8),
  can: new CylinderGeometry(0.1, 0.1, 0.24, 12),
  chip: new CylinderGeometry(0.17, 0.17, 0.04, 14),
  casing: new CylinderGeometry(0.028, 0.028, 0.1, 6),
  card: new BoxGeometry(0.26, 0.008, 0.37),
  pip: new BoxGeometry(0.06, 0.004, 0.06),
  paper: new IcosahedronGeometry(0.2, 0),
  box: new BoxGeometry(1, 1, 1),
  plane: new PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
  plate: new CylinderGeometry(0.34, 0.26, 0.05, 16),
  bag: new SphereGeometry(0.5, 10, 8),
  knot: new ConeGeometry(0.1, 0.25, 6),
  ash: new CylinderGeometry(0.3, 0.26, 0.1, 14),
  butt: new CylinderGeometry(0.02, 0.02, 0.1, 5),
  takeaway: new CylinderGeometry(0.3, 0.2, 0.36, 6),
  fly: new SphereGeometry(0.045, 6, 5),
  roach: new SphereGeometry(0.5, 8, 6),
};

const mats = new Map<string, MeshStandardMaterial>();
const m = (key: string, color: number, rough = 0.7, metal = 0): MeshStandardMaterial => {
  let v = mats.get(key);
  if (!v) mats.set(key, (v = std(color, rough, metal)));
  return v;
};

const canvasTex = (size: number, draw: (g: CanvasRenderingContext2D) => void): CanvasTexture => {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d')!);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
};

/** A soft, irregular blob for floor stains. Same seed, same stain. */
const stainTex = (kind: 'blood' | 'drink' | 'dirt' | 'scorch', seed: number): CanvasTexture =>
  canvasTex(256, (g) => {
    const base = { blood: [96, 8, 14], drink: [150, 96, 28], dirt: [58, 44, 30], scorch: [10, 8, 8] }[kind];
    const alpha = { blood: 0.92, drink: 0.5, dirt: 0.55, scorch: 0.88 }[kind];
    const blob = (x: number, y: number, r: number, a: number): void => {
      const gr = g.createRadialGradient(x, y, r * 0.15, x, y, r);
      gr.addColorStop(0, `rgba(${base[0]},${base[1]},${base[2]},${a})`);
      gr.addColorStop(0.75, `rgba(${base[0]},${base[1]},${base[2]},${a * 0.9})`);
      gr.addColorStop(1, `rgba(${base[0]},${base[1]},${base[2]},0)`);
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
    };
    blob(128, 128, 62, alpha);
    for (let i = 0; i < 9; i++) {
      const a = hash01(seed, i) * 6.28;
      const d = 30 + hash01(seed, i + 20) * 40;
      blob(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 16 + hash01(seed, i + 40) * 26, alpha * 0.9);
    }
    // drips and splashes around the edge
    for (let i = 0; i < 12; i++) {
      const a = hash01(seed, i + 60) * 6.28;
      const d = 78 + hash01(seed, i + 80) * 38;
      blob(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 3 + hash01(seed, i + 100) * 7, alpha);
    }
    if (kind === 'blood') {
      g.fillStyle = 'rgba(255,120,120,0.22)'; // a wet sheen
      g.beginPath(); g.ellipse(108, 108, 24, 12, -0.6, 0, 7); g.fill();
    }
  });

let stainCache: Record<string, MeshBasicMaterial> = {};
const stainMat = (kind: 'blood' | 'drink' | 'dirt' | 'scorch', variant: number): MeshBasicMaterial => {
  const key = `${kind}${variant}`;
  if (!stainCache[key]) {
    stainCache[key] = new MeshBasicMaterial({ map: stainTex(kind, variant * 7 + kind.length), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, toneMapped: true });
  }
  return stainCache[key]!;
};

const receiptTex = (): CanvasTexture =>
  canvasTex(64, (g) => {
    g.fillStyle = '#ece6d2';
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#7b7568';
    for (let y = 6; y < 58; y += 6) g.fillRect(8, y, 20 + ((y * 7) % 30), 2.5);
    g.fillStyle = '#a32a2a';
    g.fillRect(8, 54, 48, 3);
  });

const webTex = (): CanvasTexture =>
  canvasTex(256, (g) => {
    g.strokeStyle = 'rgba(235,235,230,0.8)';
    g.lineWidth = 1.5;
    for (let i = 0; i <= 6; i++) {
      const a = (i / 6) * (Math.PI / 2);
      g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 252, Math.sin(a) * 252); g.stroke();
    }
    for (let r = 36; r < 252; r += 34) {
      g.beginPath();
      for (let i = 0; i <= 6; i++) {
        const a = (i / 6) * (Math.PI / 2);
        const rr = r * (i % 2 ? 0.93 : 1); // the strands sag between the spokes
        const x = Math.cos(a) * rr;
        const y = Math.sin(a) * rr;
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }
  });

let pizzaTex: CanvasTexture | null = null;
let recTex: CanvasTexture | null = null;
let cobweb: CanvasTexture | null = null;
const pizzaLid = (): MeshStandardMaterial => {
  pizzaTex ??= canvasTex(128, (g) => {
    g.fillStyle = '#d9c590';
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = '#b33a2a';
    g.lineWidth = 6;
    g.strokeRect(10, 10, 108, 108);
    g.fillStyle = '#b33a2a';
    g.font = 'bold 30px Oswald, Impact, sans-serif';
    g.textAlign = 'center';
    g.fillText('PIZZA', 64, 72);
    g.fillStyle = 'rgba(120,60,10,0.45)'; // grease
    g.beginPath(); g.arc(34, 96, 14, 0, 7); g.arc(92, 30, 11, 0, 7); g.fill();
  });
  return new MeshStandardMaterial({ map: pizzaTex, roughness: 0.9 });
};

// ---------------------------------------------------------------- builders
const mesh = (g: BufferGeometry, mat: Material, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1): Mesh => {
  const o = new Mesh(g, mat);
  o.position.set(x, y, z);
  o.scale.set(sx, sy, sz);
  return o;
};

function bottle(it: ClutterItem, lying: boolean, broken = false): Group {
  const g = new Group();
  const n = Math.floor(it.rot * 10);
  const col = [0x2f6b3a, 0x7a4a14, 0x9ec8c0, 0x234a8a][n % 4]!;
  const glass = m(`glass${col}`, col, 0.15, 0.1);
  const body = new Group();
  if (broken) {
    body.add(mesh(geo.bottle, glass, 0, 0, 0, 1, 0.45, 1), mesh(geo.neck, glass, 0.22, 0.05, 0.04, 0.6, 0.5, 0.6));
    for (let i = 0; i < 4; i++) body.add(mesh(geo.box, glass, Math.cos(i * 1.7) * 0.3, -0.18, Math.sin(i * 1.7) * 0.3, 0.07, 0.01, 0.1));
  } else {
    body.add(mesh(geo.bottle, glass), mesh(geo.neck, glass, 0, 0.34, 0), mesh(geo.cap, m('cap', 0xc79a3a, 0.3, 0.8), 0, 0.48, 0));
  }
  if (lying) {
    body.rotation.z = Math.PI / 2;
    body.position.y = 0.12;
  } else body.position.y = broken ? 0.1 : 0.23;
  g.add(body);
  return g;
}

function can(it: ClutterItem, crushed: boolean): Group {
  const g = new Group();
  const col = it.rot > 3.1 ? 0xb8202a : 0xb5bcc2;
  const mat = m(`can${col}`, col, 0.3, 0.7);
  if (crushed) {
    const c = mesh(geo.can, mat, 0, 0.06, 0, 1.2, 0.3, 1.3);
    c.rotation.z = 1.3;
    g.add(c);
  } else {
    const c = mesh(geo.can, mat, 0, 0.12, 0);
    if (it.rot > 4.7) { c.rotation.z = Math.PI / 2; c.position.y = 0.1; }
    g.add(c);
  }
  return g;
}

function chipColor(n: number): number {
  return [0xc8202c, 0x1a1a1a, 0x2e6fc8, 0xf4f0e0, 0x2ea84a, 0xc79a3a][n % 6]!;
}

function pizza(it: ClutterItem): Group {
  const g = new Group();
  const cardboard = m('pizzaBox', 0xd9c590, 0.9);
  const open = it.size < 0.5 || it.rot > 4;
  g.add(mesh(geo.box, cardboard, 0, 0.05, 0, 1.15, 0.1, 1.15));
  if (open) {
    // open lid, a leftover slice and grease
    const lid = mesh(geo.box, pizzaLid(), 0, 0.5, -0.62, 1.15, 0.06, 1.1);
    lid.rotation.x = 1.15;
    g.add(lid);
    g.add(mesh(geo.takeaway, m('crust', 0xe0a050, 0.9), 0.22, 0.14, 0.15, 0.7, 0.2, 0.7));
    g.add(mesh(geo.chip, m('sauce', 0xb42a1c, 0.8), -0.2, 0.12, 0.2, 0.9, 0.5, 0.9));
  } else {
    g.add(mesh(geo.box, pizzaLid(), 0, 0.12, 0, 1.15, 0.05, 1.15));
  }
  return g;
}

function takeaway(it: ClutterItem): Group {
  const g = new Group();
  g.add(mesh(geo.takeaway, m('carton', 0xf1ece0, 0.85), 0, 0.18, 0));
  g.add(mesh(geo.takeaway, m('cartonRed', 0xc8202c, 0.8), 0, 0.3, 0, 1.03, 0.2, 1.03));
  const wire = mesh(new TorusGeometry(0.2, 0.012, 5, 12, Math.PI), m('wire', 0x888888, 0.4, 0.8), 0, 0.36, 0);
  wire.rotation.y = it.rot;
  g.add(wire);
  if (it.size < 1) g.add(mesh(geo.chip, m('noodle', 0xd9b050, 0.9), 0, 0.37, 0, 1.2, 1, 1.2));
  return g;
}

function ashtray(it: ClutterItem): Group {
  const g = new Group();
  g.add(mesh(geo.ash, m('ash', 0x2a2a2e, 0.4, 0.3)));
  g.add(mesh(geo.ash, m('ashInner', 0x1a1a1c, 0.9), 0, 0.03, 0, 0.82, 0.8, 0.82));
  const butts = it.size > 0 ? 11 : 3;
  for (let i = 0; i < butts; i++) {
    const b = mesh(geo.butt, m(i % 3 ? 'butt' : 'buttFilter', i % 3 ? 0xe8e0d0 : 0xc88a3a, 0.9), Math.cos(i * 2.4) * 0.16, 0.1 + (i % 3) * 0.02, Math.sin(i * 2.4) * 0.16);
    b.rotation.set(Math.sin(i) * 0.9, i * 1.3, Math.PI / 2 - 0.3 + Math.cos(i) * 0.5);
    g.add(b);
  }
  if (it.size > 0) g.add(mesh(geo.paper, m('ashHeap', 0x555555, 1), 0, 0.12, 0, 0.8, 0.4, 0.8)); // overflowing
  return g;
}

function paper(it: ClutterItem): Group {
  const g = new Group();
  const c = mesh(geo.paper, m('paper', 0xc4bda4, 0.95), 0, 0.13, 0, 1, 0.8, 0.9);
  c.rotation.set(it.rot, it.rot * 2, it.rot * 3);
  g.add(c);
  return g;
}

function receipt(it: ClutterItem): Group {
  recTex ??= receiptTex();
  const g = new Group();
  const r = mesh(geo.box, new MeshStandardMaterial({ map: recTex, roughness: 0.95 }), 0, 0.012, 0, 0.16, 0.012, 0.5);
  r.rotation.y = it.rot;
  g.add(r);
  return g;
}

function card(it: ClutterItem): Group {
  const g = new Group();
  const faceDown = Math.floor(it.size * 10) % 3 === 0;
  g.add(mesh(geo.card, faceDown ? m('cardBack', 0x8a1a26, 0.6) : m('cardFace', 0xf4f0e8, 0.6)));
  if (!faceDown) {
    const red = Math.floor(it.rot * 7) % 2 === 0;
    const pip = mesh(geo.pip, m(red ? 'pipRed' : 'pipBlack', red ? 0xc8202c : 0x151515, 0.6), 0, 0.007, 0);
    pip.rotation.y = Math.PI / 4;
    g.add(pip);
  }
  g.position.y = 0.006;
  return g;
}

function chipStack(it: ClutterItem): Group {
  const g = new Group();
  const h = Math.max(2, Math.min(6, it.size));
  const base = Math.floor(it.rot * 4 + it.x * 3 + 60) % 6;
  for (let c = 0; c < h; c++) g.add(mesh(geo.chip, m(`chip${(base + (c % 2) * 2) % 6}`, chipColor(base + (c % 2) * 2), 0.45), c % 2 ? 0.015 : 0, 0.02 + c * 0.042, 0));
  return g;
}

function boot(it: ClutterItem): Group {
  const g = new Group();
  const leather = m('boot', 0x2a1a12, 0.55);
  g.add(mesh(geo.box, leather, 0, 0.12, 0, 0.55, 0.24, 0.26));
  g.add(mesh(geo.box, leather, -0.32, 0.3, 0, 0.26, 0.5, 0.26));
  g.add(mesh(geo.box, m('sole', 0x0e0a08, 0.9), 0.02, 0.02, 0, 0.62, 0.05, 0.3));
  if (it.size > 0 || it.from >= 4) g.add(mesh(geo.plane, stainMat('blood', 2), 0.06, 0.255, 0, 0.5, 1, 0.3)); // blood on the toe
  g.rotation.z = it.size > 0 ? 0 : 0.0;
  if (it.size > 0) { g.rotation.z = Math.PI / 2; g.position.y = 0.13; }
  return g;
}

function towel(it: ClutterItem): Group {
  const g = new Group();
  const cloth = m('towel', 0xd8d2c0, 0.95);
  g.add(mesh(geo.box, cloth, 0, 0.05, 0, 0.9, 0.1, 0.55));
  const fold = mesh(geo.box, cloth, 0.12, 0.13, 0.03, 0.55, 0.1, 0.4);
  fold.rotation.y = 0.35;
  g.add(fold);
  g.add(mesh(geo.plane, stainMat('blood', it.size > 0 ? 1 : 0), 0.05, 0.19, 0, 0.8, 1, 0.8)); // soaked in blood
  return g;
}

function chair(it: ClutterItem): Group {
  const g = new Group();
  const w = m('chair', 0x4a2a16, 0.6);
  const body = new Group();
  body.add(mesh(geo.box, w, 0, 0, 0, 0.85, 0.09, 0.85)); // seat
  body.add(mesh(geo.box, w, 0, 0.55, -0.4, 0.85, 0.9, 0.09)); // backrest
  for (const [x, z] of [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]] as const) body.add(mesh(geo.box, w, x, -0.4, z, 0.08, 0.8, 0.08));
  body.rotation.z = Math.PI / 2 + 0.1;
  body.position.y = 0.45;
  g.add(body);
  if (it.size > 0) g.rotation.x = 0.0;
  return g;
}

function dishes(it: ClutterItem): Group {
  const g = new Group();
  for (let i = 0; i < 7; i++) {
    const p = mesh(geo.plate, m(i % 3 === 0 ? 'plateDirty' : 'plate', i % 3 === 0 ? 0xb8a880 : 0xece6d6, 0.5), (i % 2 ? 0.03 : -0.02), 0.03 + i * 0.045, (i % 3) * 0.02);
    p.rotation.y = i;
    g.add(p);
  }
  g.add(mesh(geo.plate, m('mold', 0x5a7a3a, 0.9), 0, 0.36, 0, 0.5, 0.4, 0.5)); // something green is growing
  g.add(mesh(geo.ash, m('pot', 0x555a60, 0.4, 0.7), 0.9, 0.06, 0.1, 0.9, 1.4, 0.9));
  g.add(mesh(geo.can, m('cup', 0xece6d6, 0.5), -0.8, 0.12, 0.2, 1.1, 1, 1.1));
  g.add(mesh(geo.can, m('cupDirty', 0xb8a880, 0.5), -0.6, 0.12, -0.5, 1.1, 1, 1.1));
  g.rotation.y = it.rot;
  return g;
}

/** A heap of black bin bags with a few things falling out. */
function trashHeap(it: ClutterItem): Group {
  const g = new Group();
  const n = 5 + Math.round(it.size) * 4;
  const colors = [0x16161a, 0x1c2220, 0x20181c, 0xc9b86a, 0x16161a];
  for (let i = 0; i < n; i++) {
    const layer = i < n * 0.6 ? 0 : i < n * 0.9 ? 1 : 2;
    const a = hash01(i, 7 + Math.floor(it.x * 3)) * 6.28;
    const d = layer === 0 ? 0.5 + hash01(i, 3) * 0.55 : layer === 1 ? 0.25 + hash01(i, 4) * 0.3 : 0.05;
    const s = 0.62 + hash01(i, 5) * 0.34;
    const bag = mesh(geo.bag, m(`bag${i % 5}`, colors[i % 5]!, 0.35, 0.1), Math.cos(a) * d, 0.28 + layer * 0.5, Math.sin(a) * d, s, s * 0.9, s);
    bag.rotation.y = a;
    g.add(bag);
    g.add(mesh(geo.knot, m(`bag${i % 5}`, colors[i % 5]!, 0.35, 0.1), Math.cos(a) * d, 0.28 + layer * 0.5 + s * 0.5, Math.sin(a) * d, 0.7, 0.7, 0.7));
  }
  // spilled rubbish
  for (let i = 0; i < 3 + Math.round(it.size) * 2; i++) {
    const a = hash01(i, 11) * 6.28;
    g.add(mesh(geo.paper, m('paper', 0xc4bda4, 0.95), Math.cos(a) * 1.2, 0.1, Math.sin(a) * 1.2, 0.8, 0.6, 0.8));
  }
  g.rotation.y = it.rot;
  return g;
}

function web(it: ClutterItem): Group {
  cobweb ??= webTex();
  const g = new Group();
  const mat = new MeshBasicMaterial({ map: cobweb, transparent: true, depthWrite: false, side: DoubleSide, opacity: 0.85 });
  const w = mesh(geo.plane, mat, 0, 0, 0, 3.4, 1, 3.4);
  w.position.set(1.7, 3.15, 1.7);
  g.add(w);
  g.add(mesh(geo.fly, m('spider', 0x111111, 0.6), 0.9, 3.15, 0.9, 1.4, 1, 1.4));
  // the corner it hangs in: 0 = north-west ... 3 = south-west
  g.rotation.y = it.rot * (Math.PI / 2);
  return g;
}

function stain(it: ClutterItem, kind: 'blood' | 'drink' | 'dirt' | 'scorch'): Group {
  const g = new Group();
  const y = kind === 'scorch' ? 0.026 : kind === 'blood' ? 0.024 : 0.022;
  const s = 2.1 * it.size;
  const p = mesh(geo.plane, stainMat(kind, Math.floor(it.rot * 3) % 3), 0, y, 0, s, 1, s * (0.75 + (it.rot % 1) * 0.3));
  p.rotation.y = it.rot;
  g.add(p);
  return g;
}

function build(it: ClutterItem): Group {
  switch (it.kind) {
    case 'bottle': return bottle(it, false);
    case 'bottleLying': return bottle(it, true);
    case 'bottleBroken': return bottle(it, true, true);
    case 'can': return can(it, false);
    case 'canCrushed': return can(it, true);
    case 'pizza': return pizza(it);
    case 'takeaway': return takeaway(it);
    case 'ashtray': return ashtray(it);
    case 'paper': return paper(it);
    case 'receipt': return receipt(it);
    case 'chip': return chipStack({ ...it, size: 1 });
    case 'chipStack': return chipStack(it);
    case 'card': return card(it);
    case 'casing': {
      const g = new Group();
      const c = mesh(geo.casing, m('brass', 0xc79a3a, 0.3, 0.9), 0, 0.03, 0);
      c.rotation.z = Math.PI / 2;
      g.add(c);
      return g;
    }
    case 'towel': return towel(it);
    case 'boot': return boot(it);
    case 'chair': return chair(it);
    case 'dishes': return dishes(it);
    case 'trashHeap': return trashHeap(it);
    case 'web': return web(it);
    case 'stainBlood': return stain(it, 'blood');
    case 'stainDrink': return stain(it, 'drink');
    case 'stainDirt': return stain(it, 'dirt');
    case 'scorch': return stain(it, 'scorch');
  }
}

/** Props are drawn bigger than life: the camera is high, and the mess has to read at a glance. */
const SCALE: Partial<Record<string, number>> = {
  bottle: 1.9, bottleLying: 1.9, bottleBroken: 1.9, can: 1.9, canCrushed: 1.9, chip: 2, chipStack: 2, card: 2, casing: 2.4, paper: 1.8,
  receipt: 1.9, pizza: 1.5, takeaway: 1.8, ashtray: 1.7, towel: 1.6, boot: 1.7, chair: 1.25, dishes: 1.5, trashHeap: 1.35,
  stainBlood: 1.5, stainDrink: 1.5, stainDirt: 1.6, scorch: 1.5,
};
const BIG = new Set(['pizza', 'trashHeap', 'chair', 'dishes', 'towel', 'boot']);
const FLAT = new Set(['stainBlood', 'stainDrink', 'stainDirt', 'scorch', 'web', 'receipt', 'card', 'casing']);

// ---------------------------------------------------------------- the view
interface Fly { mesh: Mesh; cx: number; cy: number; cz: number; r: number; speed: number; phase: number }
interface Roach { group: Group; x0: number; z0: number; x1: number; z1: number; period: number; offset: number }

export class HomeClutter {
  readonly group = new Group();
  private readonly flies: Fly[] = [];
  private readonly roaches: Roach[] = [];

  constructor(homeIndex: number) {
    const items = clutterFor(homeIndex);
    const anchors: Array<{ x: number; y: number; z: number }> = [];
    for (const it of items) {
      const o = build(it);
      o.position.set(it.x, it.y, it.z);
      o.scale.setScalar(SCALE[it.kind] ?? 1);
      if (it.kind !== 'web' && !it.kind.startsWith('stain') && it.kind !== 'scorch') o.rotation.y += it.rot;
      if (!FLAT.has(it.kind)) {
        const cast = BIG.has(it.kind);
        o.traverse((c) => { if (c instanceof Mesh) { c.castShadow = cast; c.receiveShadow = true; } });
      }
      this.group.add(o);
      if (it.kind === 'trashHeap' || it.kind === 'pizza' || it.kind === 'dishes' || (it.kind === 'towel')) anchors.push({ x: it.x, y: it.y + 1.1, z: it.z });
    }
    // flies orbit the garbage and the dirty dishes
    const fm = new MeshBasicMaterial({ color: 0x050505 });
    const nFlies = anchors.length ? flyCount(homeIndex) : 0;
    for (let i = 0; i < nFlies; i++) {
      const a = anchors[(i * 2 + (i % 3)) % anchors.length]!;
      const fly = new Mesh(geo.fly, fm);
      this.group.add(fly);
      this.flies.push({ mesh: fly, cx: a.x, cy: a.y, cz: a.z, r: 0.5 + hash01(i, 50) * 0.7, speed: 2.2 + hash01(i, 51) * 2.5, phase: hash01(i, 52) * 6.28 });
    }
    // cockroaches run along the walls
    const roachMat = m('roach', 0x3a2312, 0.5, 0.1);
    const lanes: Array<[number, number, number, number]> = [
      [-16.2, 9, -16.2, 0], [-14, 10.3, -2, 10.3], [-3, -10.3, 8, -10.3], [8.8, -8, 8.8, 8], [-16.2, -3, -16.2, -9], [2, 7.2, 7, 7.2], [-11, 10.3, -15, 10.3],
    ];
    for (let i = 0; i < roachCount(homeIndex); i++) {
      const lane = lanes[i % lanes.length]!;
      const g = new Group();
      const body = mesh(geo.roach, roachMat, 0, 0.06, 0, 0.34, 0.1, 0.17);
      g.add(body, mesh(geo.roach, roachMat, 0.19, 0.06, 0, 0.12, 0.07, 0.1));
      for (const s of [1, -1]) g.add(mesh(geo.box, roachMat, 0.3, 0.07, s * 0.06, 0.2, 0.012, 0.012));
      this.group.add(g);
      this.roaches.push({ group: g, x0: lane[0], z0: lane[1], x1: lane[2], z1: lane[3], period: 4.2 + hash01(i, 60) * 3, offset: hash01(i, 61) * 9 });
    }
  }

  update(now: number): void {
    for (const f of this.flies) {
      const a = now * f.speed + f.phase;
      // fast loops with sudden jitter, like a real fly
      f.mesh.position.set(f.cx + Math.cos(a) * f.r + Math.sin(a * 3.7) * 0.12, f.cy + Math.sin(a * 1.7) * 0.28, f.cz + Math.sin(a * 1.3) * f.r * 0.8 + Math.cos(a * 4.1) * 0.1);
    }
    for (const r of this.roaches) {
      const t = (now + r.offset) / r.period;
      const cycle = Math.floor(t);
      const f = t - cycle;
      const run = Math.min(1, f / 0.22); // a short dash, then a long pause
      const u = cycle % 2 === 0 ? run : 1 - run;
      const e = u * u * (3 - 2 * u);
      const x = r.x0 + (r.x1 - r.x0) * e;
      const z = r.z0 + (r.z1 - r.z0) * e;
      r.group.position.set(x, 0.02, z + Math.sin(now * 30 + r.offset) * 0.02 * (f < 0.22 ? 1 : 0));
      const dir = (cycle % 2 === 0 ? 1 : -1);
      r.group.rotation.y = -Math.atan2((r.z1 - r.z0) * dir, (r.x1 - r.x0) * dir);
    }
  }

  dispose(): void {
    this.group.removeFromParent();
  }
}

export function resetClutterCaches(): void {
  stainCache = {};
}
