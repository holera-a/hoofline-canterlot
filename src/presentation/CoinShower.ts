import { h } from './dom';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  spin: number;
  angle: number;
  size: number;
  life: number;
  coin: boolean;
  hue: number;
}

const MAX_PARTICLES = 900;
const BRASS = ['#f3d36b', '#e3b341', '#c9a24b', '#fff1b0'];
const CONFETTI = ['#a81e2b', '#efe3c4', '#e3b341', '#3f8a5e', '#d0303f'];

/**
 * Coins and confetti for the casino, drawn on a 2D canvas laid over the screen.
 * `burst` throws particles out of a point (the pay line, a card); `shower` rains coins
 * from the top for a while. Rainbow mode (alicorn jackpot) cycles every hue.
 */
export class CoinShower {
  private readonly canvas: HTMLCanvasElement;
  private readonly g: CanvasRenderingContext2D | null;
  private readonly parts: Particle[] = [];
  private rain = 0;
  private rainbow = false;
  private time = 0;

  constructor(parent: HTMLElement) {
    this.canvas = h('canvas', 'cz-particles', '', parent);
    this.g = this.canvas.getContext('2d');
  }

  burst(at: { x: number; y: number }, count: number, rainbow: boolean): void {
    for (let i = 0; i < count; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.3;
      const s = 380 + Math.random() * 900;
      this.add(at.x, at.y, Math.cos(a) * s, Math.sin(a) * s, Math.random() < 0.6, rainbow);
    }
  }

  shower(seconds: number, rainbow: boolean): void {
    this.rain = Math.max(this.rain, seconds);
    this.rainbow = rainbow;
  }

  clear(): void {
    this.parts.length = 0;
    this.rain = 0;
    if (this.g && this.canvas.width) this.g.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  private add(x: number, y: number, vx: number, vy: number, coin: boolean, rainbow: boolean): void {
    if (this.parts.length >= MAX_PARTICLES) this.parts.shift();
    this.parts.push({
      x, y, vx, vy, coin,
      spin: 6 + Math.random() * 14, angle: Math.random() * 6.28,
      size: coin ? 9 + Math.random() * 9 : 5 + Math.random() * 6,
      life: 2.6 + Math.random() * 1.6,
      hue: rainbow ? Math.random() * 360 : -1,
    });
  }

  update(dt: number): void {
    const g = this.g;
    if (!g) return;
    this.time += dt;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = this.canvas.clientWidth;
    const hgt = this.canvas.clientHeight;
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(hgt * dpr)) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(hgt * dpr);
    }
    if (this.rain > 0) {
      this.rain -= dt;
      const n = Math.ceil(dt * 160);
      for (let i = 0; i < n; i++) this.add(Math.random() * w, -20, (Math.random() - 0.5) * 120, 80 + Math.random() * 260, Math.random() < 0.7, this.rainbow);
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, hgt);
    if (!this.parts.length) return;
    let write = 0;
    for (const p of this.parts) {
      p.life -= dt;
      if (p.life <= 0 || p.y > hgt + 40) continue;
      p.vy += 1400 * dt;
      p.vx *= Math.exp(-1.2 * dt);
      if (!p.coin) {
        p.vy = Math.min(p.vy, 260); // paper flutters down slowly
        p.vx += Math.sin(this.time * 6 + p.angle) * 40 * dt;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.angle += p.spin * dt;
      this.parts[write++] = p;
      g.save();
      g.translate(p.x, p.y);
      g.globalAlpha = Math.min(1, p.life * 1.5);
      if (p.coin) {
        // a coin seen from the side as it spins: an ellipse that narrows and widens
        const sx = Math.abs(Math.cos(p.angle)) * 0.9 + 0.1;
        g.scale(sx, 1);
        g.beginPath();
        g.arc(0, 0, p.size, 0, Math.PI * 2);
        g.fillStyle = p.hue >= 0 ? `hsl(${(p.hue + this.time * 240) % 360} 90% 62%)` : BRASS[Math.floor(p.angle * 3) & 3]!;
        g.fill();
        g.lineWidth = 2;
        g.strokeStyle = '#3a2208';
        g.stroke();
        g.beginPath();
        g.arc(0, 0, p.size * 0.55, 0, Math.PI * 2);
        g.strokeStyle = 'rgba(58, 34, 8, 0.55)';
        g.stroke();
      } else {
        g.rotate(p.angle);
        g.scale(1, Math.cos(p.angle * 1.7));
        g.fillStyle = p.hue >= 0 ? `hsl(${(p.hue + this.time * 300) % 360} 95% 60%)` : CONFETTI[Math.floor(p.size * 7) % CONFETTI.length]!;
        g.fillRect(-p.size, -p.size * 0.35, p.size * 2, p.size * 0.7);
      }
      g.restore();
    }
    this.parts.length = write;
  }
}
