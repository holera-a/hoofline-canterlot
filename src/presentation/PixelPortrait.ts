import type { Mood } from '../domain/content/story';
import type { BossTalkId } from '../domain/content/bossTalk';
import { bossBust } from './bossArt';
import { ponyBust } from './storyArt';

export type PortraitWho = 'lucky' | 'parcel' | BossTalkId;
const isBoss = (who: PortraitWho): who is BossTalkId => who !== 'lucky' && who !== 'parcel';

/** Resolution of the portrait in "game pixels" (it is shown 3-4x bigger without smoothing). */
const SIZE = 64;
/** The face crop of the 420x440 bust art (eye and muzzle in the middle). */
const CROP = { x: 150, y: 30, w: 270, h: 270 };
/** Animation rate of the portrait (frames per second), like an old arcade sprite. */
const FPS = 12;

/** 4x4 ordered (Bayer) dither matrix, normalised to -0.5..0.5. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => v / 16 - 0.5);

interface Palette {
  /** Background stripes and the glow behind the head. */
  readonly a: [number, number, number];
  readonly b: [number, number, number];
  /** Rim light on the side of the head. */
  readonly rim: [number, number, number];
}

const hexRgb = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

/** Hotline-Miami-ish backgrounds per mood (and a sick red for the skeleton). */
const PALETTES: Record<string, Palette> = {
  lucky: { a: hexRgb('#ff2fa0'), b: hexRgb('#4a0f9a'), rim: hexRgb('#4dfcff') },
  parcel: { a: hexRgb('#19d4ff'), b: hexRgb('#1a2a8a'), rim: hexRgb('#ffe14d') },
  angry: { a: hexRgb('#ff2a2a'), b: hexRgb('#3a0008'), rim: hexRgb('#ffd23f') },
  happy: { a: hexRgb('#ffd23f'), b: hexRgb('#c2341a'), rim: hexRgb('#ffffff') },
  sad: { a: hexRgb('#4a6aff'), b: hexRgb('#0a0f2a'), rim: hexRgb('#9fd8ff') },
  surprised: { a: hexRgb('#7dff6b'), b: hexRgb('#0f4a3a'), rim: hexRgb('#ff6ad5') },
  skeleton: { a: hexRgb('#5a0a0a'), b: hexRgb('#050505'), rim: hexRgb('#ff2a2a') },
  /** Floor bosses after the fight: blood red stripes on black, a sick green rim light. */
  boss: { a: hexRgb('#8a0a14'), b: hexRgb('#120204'), rim: hexRgb('#9aff6a') },
};

const INK = hexRgb('#120810');

/**
 * A Hotline-Miami style talking head in real pixel art. The vector bust is rendered small
 * (64x64), crushed to a few colour levels with ordered dithering, outlined with a 1-pixel ink line
 * and lit by a coloured rim light, then drawn over a scrolling dithered stripe background. Frames
 * (mood x mouth open/closed x blink) are cached; the portrait twitches one pixel at 12 fps.
 */
export class PixelPortrait {
  readonly canvas: HTMLCanvasElement;
  private readonly g: CanvasRenderingContext2D | null;
  private readonly frames = new Map<string, HTMLCanvasElement | 'loading'>();
  private mood: Mood = 'neutral';
  private wear = 0;
  private talking = false;
  private clock = 0;
  private tick = 0;
  private blinkIn = 2 + Math.random() * 2;
  private blinking = 0;
  private mouthOpen = false;

  constructor(private who: PortraitWho, private readonly mirror: boolean) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = SIZE;
    this.canvas.height = SIZE;
    this.canvas.className = 'px-portrait';
    this.g = this.canvas.getContext('2d');
  }

  /** Shows somebody else (the boss portrait is reused for every boss). */
  setWho(who: PortraitWho): void {
    if (who === this.who) return;
    this.who = who;
    this.frames.clear();
  }

  setLook(wear: number, mood: Mood): void {
    this.wear = wear;
    this.mood = mood;
    // warm the cache so talking and blinking never wait for an image to load
    this.frame(false, false);
    this.frame(true, false);
    this.frame(false, true);
  }

  setTalking(on: boolean): void {
    this.talking = on;
  }

  update(dt: number): void {
    this.clock += dt;
    this.blinkIn -= dt;
    if (this.blinkIn <= 0) {
      this.blinking = 0.14;
      this.blinkIn = 2.5 + Math.random() * 3;
    }
    this.blinking = Math.max(0, this.blinking - dt);
    this.tick += dt;
    if (this.tick < 1 / FPS) return;
    this.tick = 0;
    this.mouthOpen = this.talking ? !this.mouthOpen : false;
    this.draw();
  }

  // ------------------------------------------------------------------ frames
  private key(open: boolean, blink: boolean): string {
    return `${this.wear}|${this.mood}|${open ? 1 : 0}|${blink ? 1 : 0}`;
  }

  /** Returns the cached pixel frame, or starts building it (the SVG has to load first). */
  private frame(open: boolean, blink: boolean): HTMLCanvasElement | null {
    const key = this.key(open, blink);
    const have = this.frames.get(key);
    if (have && have !== 'loading') return have;
    if (!have) {
      this.frames.set(key, 'loading');
      const who = this.who;
      const art = isBoss(who) ? bossBust(who, { mood: this.mood, open, blink }) : ponyBust(who, this.wear, { mood: this.mood, open, blink });
      const svg = art
        .replace('viewBox="0 0 420 440"', `viewBox="${CROP.x} ${CROP.y} ${CROP.w} ${CROP.h}" width="${SIZE * 2}" height="${SIZE * 2}" xmlns="http://www.w3.org/2000/svg"`)
        .replace(/class="[^"]*"/g, '');
      const img = new Image();
      img.onload = () => this.frames.set(key, this.pixelate(img));
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    }
    return null;
  }

  /** Vector -> pixel art: downscale, dither + posterize, rim light, 1-pixel outline. */
  private pixelate(img: HTMLImageElement): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = SIZE;
    c.height = SIZE;
    const g = c.getContext('2d')!;
    if (this.mirror) {
      g.translate(SIZE, 0);
      g.scale(-1, 1);
    }
    g.drawImage(img, 0, 0, SIZE, SIZE);
    const data = g.getImageData(0, 0, SIZE, SIZE);
    const px = data.data;
    const levels = 5;
    const alpha = new Uint8Array(SIZE * SIZE);
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const i = (y * SIZE + x) * 4;
        const solid = px[i + 3]! > 110;
        alpha[y * SIZE + x] = solid ? 1 : 0;
        if (!solid) {
          px[i + 3] = 0;
          continue;
        }
        const d = BAYER[(y & 3) * 4 + (x & 3)]!;
        for (let k = 0; k < 3; k++) {
          const v = px[i + k]! / 255 + d / levels;
          px[i + k] = Math.round(Math.max(0, Math.min(1, v)) * (levels - 1)) * (255 / (levels - 1));
        }
        px[i + 3] = 255;
      }
    }
    const pal = this.palette();
    const solidAt = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < SIZE && y < SIZE && alpha[y * SIZE + x] === 1;
    // rim light: the edge facing the light (left for Lucky, right for the mail pony) glows
    const lightDx = this.mirror ? 1 : -1;
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        if (!solidAt(x, y) || solidAt(x + lightDx, y)) continue;
        const i = (y * SIZE + x) * 4;
        for (let k = 0; k < 3; k++) px[i + k] = Math.round(px[i + k]! * 0.3 + pal.rim[k]! * 0.7);
      }
    }
    // 1-pixel ink outline around the silhouette
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        if (solidAt(x, y)) continue;
        if (!(solidAt(x - 1, y) || solidAt(x + 1, y) || solidAt(x, y - 1) || solidAt(x, y + 1))) continue;
        const i = (y * SIZE + x) * 4;
        px[i] = INK[0];
        px[i + 1] = INK[1];
        px[i + 2] = INK[2];
        px[i + 3] = 255;
      }
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.putImageData(data, 0, 0);
    return c;
  }

  private palette(): Palette {
    if (isBoss(this.who)) return PALETTES.boss!;
    if (this.wear >= 4 && this.who === 'parcel') return PALETTES.skeleton!;
    return PALETTES[this.mood] ?? PALETTES[this.who]!;
  }

  // ------------------------------------------------------------------ drawing
  private draw(): void {
    const g = this.g;
    if (!g) return;
    const who = this.who;
    const pal = isBoss(who) || !(this.mood === 'neutral' || this.mood === 'smirk') ? this.palette() : this.wear >= 4 && who === 'parcel' ? PALETTES.skeleton! : PALETTES[who]!;
    // dithered diagonal stripes that scroll, with a darker band at the bottom
    const img = g.createImageData(SIZE, SIZE);
    const p = img.data;
    const shift = Math.floor(this.clock * 14);
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const band = (x + y + shift) % 16;
        const edge = band === 7 || band === 15 ? BAYER[(y & 3) * 4 + (x & 3)]! > 0 : band < 8;
        const c = edge ? pal.a : pal.b;
        const shade = y > SIZE * 0.78 ? 0.55 : 1;
        const i = (y * SIZE + x) * 4;
        p[i] = c[0] * shade;
        p[i + 1] = c[1] * shade;
        p[i + 2] = c[2] * shade;
        p[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    const face = this.frame(this.mouthOpen, this.blinking > 0) ?? this.frame(false, false);
    if (face) {
      // the HM twitch: the head jumps by one pixel now and then, harder while talking
      const jx = this.talking ? (Math.random() < 0.5 ? -1 : 1) : Math.random() < 0.15 ? 1 : 0;
      const jy = this.talking && Math.random() < 0.5 ? -1 : 0;
      g.drawImage(face, jx, jy + (this.talking && this.mouthOpen ? 1 : 0));
    }
  }
}
