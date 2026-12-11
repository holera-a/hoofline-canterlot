/**
 * Procedural textures painted with the 2D canvas (no image files). Every
 * floor texture covers TILE x TILE world units and tiles seamlessly; wall
 * textures cover TILE units horizontally and TILE vertically (wainscot at the bottom).
 */
import { CanvasTexture, ClampToEdgeWrapping, RepeatWrapping, SRGBColorSpace } from 'three';
import type { FloorKind, WallKind } from '../../domain/content/floors';

export const TILE = 4;
const SIZE = 512;

/** Tiny deterministic PRNG so textures look the same on every load. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(size = SIZE): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d')!];
}

function finish(c: HTMLCanvasElement, repeat = true): CanvasTexture {
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = repeat ? RepeatWrapping : ClampToEdgeWrapping;
  t.anisotropy = 8;
  return t;
}

/** Sprinkles fine noise over the whole canvas (breaks the "flat colour" look). */
function grain(g: CanvasRenderingContext2D, size: number, amount: number, r: () => number): void {
  const img = g.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (r() - 0.5) * amount;
    img.data[i]! += n;
    img.data[i + 1]! += n;
    img.data[i + 2]! += n;
  }
  g.putImageData(img, 0, 0);
}

/** Draws `fn` at the 9 wrapped offsets so anything crossing an edge reappears on the other side. */
function wrapped(size: number, fn: (dx: number, dy: number) => void): void {
  for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) fn(dx, dy);
}

function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number): number => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

// ---------------------------------------------------------------- floors
function paintMarble(g: CanvasRenderingContext2D, r: () => number): void {
  const half = SIZE / 2;
  for (let ix = 0; ix < 2; ix++) {
    for (let iy = 0; iy < 2; iy++) {
      const light = (ix + iy) % 2 === 0;
      g.fillStyle = light ? '#e8e0d0' : '#8f8a86';
      g.fillRect(ix * half, iy * half, half, half);
      // veins
      for (let v = 0; v < 6; v++) {
        g.strokeStyle = light ? `rgba(120,110,100,${0.12 + r() * 0.2})` : `rgba(235,230,220,${0.1 + r() * 0.15})`;
        g.lineWidth = 0.6 + r() * 1.6;
        g.beginPath();
        const x0 = ix * half + r() * half;
        const y0 = iy * half + r() * half;
        g.moveTo(x0, y0);
        g.bezierCurveTo(x0 + (r() - 0.5) * 140, y0 + (r() - 0.5) * 140, x0 + (r() - 0.5) * 140, y0 + (r() - 0.5) * 140, x0 + (r() - 0.5) * 200, y0 + (r() - 0.5) * 200);
        g.stroke();
      }
      // polish gradient
      const grd = g.createLinearGradient(ix * half, iy * half, (ix + 1) * half, (iy + 1) * half);
      grd.addColorStop(0, 'rgba(255,255,255,0.08)');
      grd.addColorStop(1, 'rgba(0,0,0,0.08)');
      g.fillStyle = grd;
      g.fillRect(ix * half, iy * half, half, half);
    }
  }
  g.strokeStyle = 'rgba(40,36,34,0.85)';
  g.lineWidth = 3;
  for (let i = 0; i <= 2; i++) {
    g.beginPath(); g.moveTo(i * half, 0); g.lineTo(i * half, SIZE); g.stroke();
    g.beginPath(); g.moveTo(0, i * half); g.lineTo(SIZE, i * half); g.stroke();
  }
  // brass inlay dots at the corners
  g.fillStyle = '#b8903c';
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { g.beginPath(); g.arc(i * half, j * half, 7, 0, 7); g.fill(); }
}

function paintParquet(g: CanvasRenderingContext2D, r: () => number, base = '#8a5a30'): void {
  g.fillStyle = shade(base, 0.5);
  g.fillRect(0, 0, SIZE, SIZE);
  const rowH = SIZE / 16;
  const plankW = SIZE / 4;
  for (let row = 0; row < 16; row++) {
    const offset = (row % 2) * (plankW / 2) + Math.floor(r() * 2) * (plankW / 4);
    for (let col = -1; col < 5; col++) {
      const x = col * plankW + offset;
      const tone = 0.75 + r() * 0.5;
      wrapped(SIZE, (dx, dy) => {
        g.fillStyle = shade(base, tone);
        g.fillRect(x + dx + 1, row * rowH + dy + 1, plankW - 2, rowH - 2);
        for (let k = 0; k < 5; k++) {
          g.strokeStyle = `rgba(30,15,5,${0.08 + r() * 0.12})`;
          g.lineWidth = 1;
          g.beginPath();
          const yy = row * rowH + dy + 3 + r() * (rowH - 6);
          g.moveTo(x + dx + 2, yy);
          g.lineTo(x + dx + plankW - 3, yy + (r() - 0.5) * 3);
          g.stroke();
        }
        g.fillStyle = 'rgba(255,230,190,0.05)';
        g.fillRect(x + dx + 1, row * rowH + dy + 1, plankW - 2, 3);
      });
    }
  }
}

function paintCarpet(g: CanvasRenderingContext2D, r: () => number, base: string, line: string, dot: string): void {
  g.fillStyle = base;
  g.fillRect(0, 0, SIZE, SIZE);
  const step = SIZE / 4;
  g.lineWidth = 3;
  for (let i = -1; i < 5; i++) {
    for (let j = -1; j < 5; j++) {
      const cx = i * step + step / 2;
      const cy = j * step + step / 2;
      wrapped(SIZE, (dx, dy) => {
        g.strokeStyle = line;
        g.globalAlpha = 0.55;
        g.beginPath();
        g.moveTo(cx + dx, cy - step * 0.42 + dy);
        g.lineTo(cx + step * 0.42 + dx, cy + dy);
        g.lineTo(cx + dx, cy + step * 0.42 + dy);
        g.lineTo(cx - step * 0.42 + dx, cy + dy);
        g.closePath();
        g.stroke();
        g.globalAlpha = 0.35;
        g.strokeRect(cx - step * 0.16 + dx, cy - step * 0.16 + dy, step * 0.32, step * 0.32);
        g.globalAlpha = 0.8;
        g.fillStyle = dot;
        g.beginPath(); g.arc(cx + dx, cy + dy, 4, 0, 7); g.fill();
        g.globalAlpha = 1;
      });
    }
  }
  // woven fibres
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},${0.03 + r() * 0.05})`;
    g.fillRect(r() * SIZE, r() * SIZE, 1 + r() * 2, 1 + r() * 2);
  }
}

function paintConcrete(g: CanvasRenderingContext2D, r: () => number): void {
  g.fillStyle = '#6d6b66';
  g.fillRect(0, 0, SIZE, SIZE);
  for (let i = 0; i < 70; i++) {
    const x = r() * SIZE;
    const y = r() * SIZE;
    const rad = 20 + r() * 80;
    wrapped(SIZE, (dx, dy) => {
      const grd = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad);
      const dark = r() > 0.5;
      grd.addColorStop(0, dark ? 'rgba(30,30,28,0.12)' : 'rgba(200,198,190,0.1)');
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd;
      g.fillRect(x + dx - rad, y + dy - rad, rad * 2, rad * 2);
    });
  }
  g.strokeStyle = 'rgba(20,20,18,0.5)';
  g.lineWidth = 2;
  for (let i = 0; i <= 2; i++) {
    g.beginPath(); g.moveTo(i * SIZE / 2, 0); g.lineTo(i * SIZE / 2, SIZE); g.stroke();
    g.beginPath(); g.moveTo(0, i * SIZE / 2); g.lineTo(SIZE, i * SIZE / 2); g.stroke();
  }
  g.strokeStyle = 'rgba(20,20,18,0.35)';
  g.lineWidth = 1;
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    let x = r() * SIZE;
    let y = r() * SIZE;
    g.moveTo(x, y);
    for (let k = 0; k < 8; k++) { x += (r() - 0.5) * 40; y += (r() - 0.5) * 40; g.lineTo(x, y); }
    g.stroke();
  }
}

function paintSteel(g: CanvasRenderingContext2D, r: () => number): void {
  g.fillStyle = '#4a4d52';
  g.fillRect(0, 0, SIZE, SIZE);
  const half = SIZE / 2;
  for (let ix = 0; ix < 2; ix++) {
    for (let iy = 0; iy < 2; iy++) {
      const grd = g.createLinearGradient(ix * half, iy * half, (ix + 1) * half, (iy + 1) * half);
      grd.addColorStop(0, `rgb(${88 + r() * 14},${92 + r() * 14},${98 + r() * 14})`);
      grd.addColorStop(1, `rgb(${60 + r() * 14},${63 + r() * 14},${68 + r() * 14})`);
      g.fillStyle = grd;
      g.fillRect(ix * half + 3, iy * half + 3, half - 6, half - 6);
      // diamond tread
      g.strokeStyle = 'rgba(255,255,255,0.08)';
      g.lineWidth = 2;
      for (let k = 0; k < half; k += 18) {
        g.beginPath(); g.moveTo(ix * half + k, iy * half + 4); g.lineTo(ix * half + k + 12, iy * half + 16); g.stroke();
      }
      // rivets
      g.fillStyle = '#2a2c30';
      for (const [rx, ry] of [[14, 14], [half - 14, 14], [14, half - 14], [half - 14, half - 14]] as const) {
        g.beginPath(); g.arc(ix * half + rx, iy * half + ry, 5, 0, 7); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.25)';
        g.beginPath(); g.arc(ix * half + rx - 1.5, iy * half + ry - 1.5, 2, 0, 7); g.fill();
        g.fillStyle = '#2a2c30';
      }
    }
  }
  // rust and grime streaks
  for (let i = 0; i < 25; i++) {
    g.fillStyle = `rgba(${110 + r() * 50},${50 + r() * 20},20,${0.05 + r() * 0.1})`;
    g.fillRect(r() * SIZE, r() * SIZE, 2 + r() * 6, 20 + r() * 80);
  }
}

function paintFelt(g: CanvasRenderingContext2D, r: () => number): void {
  g.fillStyle = '#10603a';
  g.fillRect(0, 0, SIZE, SIZE);
  for (let i = 0; i < 20000; i++) {
    g.fillStyle = `rgba(${r() > 0.5 ? '120,220,160' : '0,30,15'},${0.04 + r() * 0.06})`;
    g.fillRect(r() * SIZE, r() * SIZE, 1.5, 1.5);
  }
}

function paintParty(g: CanvasRenderingContext2D, r: () => number): void {
  paintParquet(g, r, '#c89a62');
  const colors = ['#ff4d8d', '#ffd23f', '#4dd2ff', '#7dff6b', '#b96bff', '#ff8a1f'];
  for (let i = 0; i < 70; i++) {
    g.fillStyle = colors[Math.floor(r() * colors.length)]!;
    g.globalAlpha = 0.85;
    const x = r() * SIZE;
    const y = r() * SIZE;
    g.save();
    g.translate(x, y);
    g.rotate(r() * 6.28);
    g.fillRect(-4, -2, 8, 4);
    g.restore();
    g.globalAlpha = 1;
  }
}

/** Mossy flagstones: grey slabs with green growing in the joints. */
function paintMoss(g: CanvasRenderingContext2D, r: () => number): void {
  g.fillStyle = '#35422c';
  g.fillRect(0, 0, SIZE, SIZE);
  const n = 4;
  const s = SIZE / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = i * s + 5 + (j % 2) * 8;
    const y = j * s + 5;
    g.fillStyle = `rgb(${88 + r() * 24},${96 + r() * 22},${80 + r() * 20})`;
    g.fillRect(x, y, s - 10, s - 10);
    for (let k = 0; k < 18; k++) {
      g.fillStyle = `rgba(${40 + r() * 30},${90 + r() * 50},${34 + r() * 20},${0.25 + r() * 0.35})`;
      g.beginPath(); g.ellipse(x + r() * (s - 10), y + r() * (s - 10), 4 + r() * 12, 3 + r() * 8, r() * 3, 0, 7); g.fill();
    }
  }
}

/** Dark cobbles, wet and uneven. */
function paintCobble(g: CanvasRenderingContext2D, r: () => number): void {
  g.fillStyle = '#1e211c';
  g.fillRect(0, 0, SIZE, SIZE);
  for (let k = 0; k < 120; k++) {
    const x = r() * SIZE;
    const y = r() * SIZE;
    const rad = 14 + r() * 14;
    const v = 56 + r() * 36;
    wrapped(SIZE, (dx, dy) => {
      g.fillStyle = `rgb(${v},${v + 4},${v - 4})`;
      g.beginPath(); g.ellipse(x + dx, y + dy, rad, rad * 0.85, r() * 3, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.06)';
      g.beginPath(); g.ellipse(x + dx - 3, y + dy - 3, rad * 0.5, rad * 0.35, 0, 0, 7); g.fill();
    });
  }
}

const FLOOR_PAINTERS: Record<FloorKind, (g: CanvasRenderingContext2D, r: () => number) => void> = {
  marble: paintMarble,
  parquet: (g, r) => paintParquet(g, r),
  carpetBurgundy: (g, r) => paintCarpet(g, r, '#5c1520', '#c9a24a', '#e8c872'),
  carpetTeal: (g, r) => paintCarpet(g, r, '#123c40', '#c9a24a', '#e8c872'),
  carpetGreen: (g, r) => paintCarpet(g, r, '#12392a', '#c9a24a', '#e8c872'),
  concrete: paintConcrete,
  felt: paintFelt,
  steel: paintSteel,
  partyWood: paintParty,
  moss: paintMoss,
  cobble: paintCobble,
};

/** Rough look of each floor: [roughness, metalness]. */
export const FLOOR_SURFACE: Record<FloorKind, [number, number]> = {
  marble: [0.28, 0.05], parquet: [0.42, 0], carpetBurgundy: [0.95, 0], carpetTeal: [0.95, 0], carpetGreen: [0.95, 0],
  concrete: [0.9, 0], felt: [1, 0], steel: [0.45, 0.6], partyWood: [0.4, 0], moss: [0.92, 0], cobble: [0.7, 0],
};

const floorCache = new Map<FloorKind, CanvasTexture>();
export function floorTexture(kind: FloorKind): CanvasTexture {
  let t = floorCache.get(kind);
  if (!t) {
    const [c, g] = canvas();
    const r = rng(kind.length * 977 + kind.charCodeAt(0));
    FLOOR_PAINTERS[kind](g, r);
    grain(g, SIZE, kind === 'marble' ? 6 : 12, r);
    t = finish(c);
    floorCache.set(kind, t);
  }
  return t;
}

// ----------------------------------------------------------------- walls
/** Fraction of a wall texture (from the bottom) occupied by the wainscot panelling. */
export const WAINSCOT = 0.3;

interface WallStyle { paper: string; pattern: string; panel: string; rail: string; kind: 'damask' | 'stripe' | 'dots' | 'plain' | 'panels' | 'leaves' }
const WALL_STYLES: Record<WallKind, WallStyle> = {
  ivory: { paper: '#d9ccb0', pattern: '#c4b48f', panel: '#4a2e1a', rail: '#c9a24a', kind: 'damask' },
  wood: { paper: '#4a2c18', pattern: '#3a2112', panel: '#2e1a0e', rail: '#b8903c', kind: 'panels' },
  pastel: { paper: '#f0b6cf', pattern: '#fbd9e6', panel: '#f4efe6', rail: '#ffffff', kind: 'dots' },
  emerald: { paper: '#1f5a40', pattern: '#2a7552', panel: '#2a1a10', rail: '#c9a24a', kind: 'damask' },
  burgundy: { paper: '#6a1a26', pattern: '#852636', panel: '#24120c', rail: '#c9a24a', kind: 'stripe' },
  concrete: { paper: '#76736c', pattern: '#5d5a54', panel: '#4b4a46', rail: '#e8a020', kind: 'plain' },
  hedge: { paper: '#1f4a24', pattern: '#2f6a32', panel: '#5a5448', rail: '#8a8070', kind: 'leaves' },
};

const wallCache = new Map<WallKind, CanvasTexture>();
export function wallTexture(kind: WallKind): CanvasTexture {
  let t = wallCache.get(kind);
  if (t) return t;
  const st = WALL_STYLES[kind];
  const r = rng(kind.length * 131 + 7);
  const [c, g] = canvas();
  const top = SIZE * (1 - WAINSCOT);
  // wallpaper
  g.fillStyle = st.paper;
  g.fillRect(0, 0, SIZE, top);
  g.fillStyle = st.pattern;
  const step = SIZE / 8;
  if (st.kind === 'damask') {
    for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) {
      const x = i * step + step / 2 + (j % 2) * step / 2;
      const y = j * step * 0.9 + step * 0.5;
      g.beginPath(); g.ellipse(x % SIZE, y, 7, 15, 0, 0, 7); g.fill();
      g.beginPath(); g.ellipse(x % SIZE, y, 15, 5, 0, 0, 7); g.fill();
    }
  } else if (st.kind === 'stripe') {
    for (let i = 0; i < 16; i++) g.fillRect(i * (SIZE / 16), 0, SIZE / 32, top);
    g.fillStyle = 'rgba(201,162,74,0.5)';
    for (let i = 0; i < 16; i++) g.fillRect(i * (SIZE / 16) + SIZE / 32, 0, 2, top);
  } else if (st.kind === 'dots') {
    for (let i = 0; i < 12; i++) for (let j = 0; j < 8; j++) { g.beginPath(); g.arc(i * 44 + (j % 2) * 22, j * 40 + 14, 6, 0, 7); g.fill(); }
  } else if (st.kind === 'leaves') {
    for (let i = 0; i < 520; i++) {
      const hue = 95 + r() * 40;
      g.fillStyle = `hsl(${hue},${40 + r() * 25}%,${14 + r() * 22}%)`;
      g.beginPath(); g.ellipse(r() * SIZE, r() * top, 6 + r() * 10, 3 + r() * 5, r() * 3, 0, 7); g.fill();
    }
  } else if (st.kind === 'panels') {
    g.fillStyle = 'rgba(0,0,0,0.35)';
    for (let i = 0; i < 8; i++) g.fillRect(i * step, 0, 3, top);
  } else {
    for (let i = 0; i < 60; i++) {
      g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},0.05)`;
      g.fillRect(r() * SIZE, r() * top, 20 + r() * 60, 20 + r() * 40);
    }
  }
  // wainscot
  g.fillStyle = st.panel;
  g.fillRect(0, top, SIZE, SIZE - top);
  g.strokeStyle = 'rgba(0,0,0,0.45)';
  g.lineWidth = 3;
  for (let i = 0; i < 4; i++) g.strokeRect(i * (SIZE / 4) + 12, top + 18, SIZE / 4 - 24, SIZE - top - 40);
  g.strokeStyle = 'rgba(255,255,255,0.08)';
  g.lineWidth = 1.5;
  for (let i = 0; i < 4; i++) g.strokeRect(i * (SIZE / 4) + 15, top + 21, SIZE / 4 - 30, SIZE - top - 46);
  // chair rail + baseboard
  g.fillStyle = st.rail;
  g.fillRect(0, top - 5, SIZE, 10);
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.fillRect(0, top + 5, SIZE, 6);
  g.fillStyle = 'rgba(0,0,0,0.5)';
  g.fillRect(0, SIZE - 22, SIZE, 22);
  if (kind === 'concrete') {
    // hazard stripe along the bottom
    for (let i = -2; i < 20; i++) {
      g.fillStyle = i % 2 ? '#e8a020' : '#222';
      g.beginPath();
      g.moveTo(i * 30, SIZE); g.lineTo(i * 30 + 30, SIZE); g.lineTo(i * 30 + 55, SIZE - 22); g.lineTo(i * 30 + 25, SIZE - 22);
      g.fill();
    }
  }
  grain(g, SIZE, 14, r);
  t = finish(c);
  wallCache.set(kind, t);
  return t;
}

// ---------------------------------------------------------------- misc
/** Soft white-to-transparent disc: used for fake light pools and shadows blobs. */
export function glowTexture(): CanvasTexture {
  const [c, g] = canvas(128);
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  return finish(c, false);
}

/** Bark for timberwolves and wooden props. */
export function barkTexture(): CanvasTexture {
  const [c, g] = canvas(256);
  const r = rng(99);
  g.fillStyle = '#5a3d22';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) {
    g.strokeStyle = `rgba(${r() > 0.5 ? '20,10,4' : '160,120,70'},${0.15 + r() * 0.25})`;
    g.lineWidth = 1 + r() * 3;
    g.beginPath();
    const x = r() * 256;
    g.moveTo(x, 0);
    g.bezierCurveTo(x + (r() - 0.5) * 30, 80, x + (r() - 0.5) * 30, 170, x + (r() - 0.5) * 20, 256);
    g.stroke();
  }
  grain(g, 256, 30, r);
  return finish(c);
}

/** A label painted on a canvas (roulette pads, signs). */
export function labelTexture(text: string, fg: string, bg: string): CanvasTexture {
  const [c, g] = canvas(256);
  g.fillStyle = bg;
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = fg;
  g.font = 'bold 64px Oswald, Impact, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 128, 128);
  return finish(c, false);
}
