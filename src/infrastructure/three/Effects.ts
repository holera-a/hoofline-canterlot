import { Color } from 'three';
import type { EventBus } from '../../application/EventBus';
import type { PostFx } from './post';
import type { Particles } from './particles';

const RAINBOW = [0xff2b6b, 0xff9a2b, 0xffe14d, 0x4dff88, 0x19c3ff, 0x8a5cff];
const rnd = (a: number, b: number): number => a + Math.random() * (b - a);

/**
 * Event listeners that turn simulation events into pixels: particles, screen
 * shake, flashes and post-processing kicks. (Observer pattern: the simulation
 * never calls this class, it only announces events on the bus.)
 */
export class Effects {
  /** Current camera shake amount in world units; the camera rig reads it. */
  shake = 0;
  private flash = new Color(1, 1, 1);
  private flashAlpha = 0;
  private aberration = 0;
  private hueKick = 0;
  private wobble = 0;

  constructor(bus: EventBus, particles: Particles, private readonly post: PostFx) {
    const p = particles;

    bus.on('shot', (e) => {
      const dx = Math.cos(e.angle);
      const dz = Math.sin(e.angle);
      p.burst(e.x + dx, 1.4, e.z + dz, 5, 0x9ffcff, 7, 0.14, 0.25, 1);
      this.shake = Math.max(this.shake, e.weapon === 'shotgun' ? 0.35 : e.weapon === 'cannon' ? 0.5 : 0.08);
    });
    bus.on('impact', (e) => {
      p.burst(e.x, 1.1, e.z, e.wall ? 5 : 8, e.color, 6, 0.14, 0.3, 2);
      if (e.wall) p.ring(e.x, e.z, 0.7, e.color, 0.2, 0.9);
    });
    bus.on('explosion', (e) => {
      p.burst(e.x, 1, e.z, 46, e.color, e.radius * 4.5, 0.26, 0.7, 5);
      p.ring(e.x, e.z, e.radius, e.color, 0.5);
      p.ring(e.x, e.z, e.radius * 0.6, 0xffffff, 0.3);
      this.shake = Math.max(this.shake, e.hostile ? 0.7 : 1.0);
      this.kick(0.8, 0.012);
    });
    bus.on('enemyHit', (e) => {
      p.burst(e.x, 1.4, e.z, e.crit ? 14 : 6, e.crit ? 0xffe14d : 0xffffff, 8, 0.16, 0.35, 3);
      if (!e.killed) this.shake = Math.max(this.shake, 0.12);
    });
    bus.on('enemyKilled', (e) => {
      const heavy = e.enemy === 'discord' || e.enemy === 'wolf';
      const base = e.enemy === 'goldPinata' ? 0xffd23f : e.enemy === 'pinata' ? 0xff6ad5 : 0x7dff6b;
      p.burst(e.x, 1.2, e.z, heavy ? 60 : 28, base, heavy ? 15 : 10, 0.22, 0.7, 4);
      p.ring(e.x, e.z, heavy ? 3.5 : 2, base, 0.4);
      const isPinata = e.enemy === 'pinata' || e.enemy === 'goldPinata';
      const n = isPinata ? 34 : 14;
      for (let i = 0; i < n; i++) {
        const a = Math.atan2(e.dirZ, e.dirX) + rnd(-0.9, 0.9);
        const s = rnd(4, 14);
        p.chunk(e.x, 1.2, e.z, Math.cos(a) * s, rnd(4, 11), Math.sin(a) * s, isPinata ? RAINBOW[i % 6]! : i % 2 ? 0x1a1030 : base, rnd(0.16, 0.34), rnd(0.8, 1.5));
      }
      this.shake = Math.max(this.shake, heavy ? 0.8 : 0.3);
      this.kick(0.35 + Math.min(e.combo, 20) * 0.02, 0.004);
    });
    bus.on('enemySpawned', (e) => {
      p.ring(e.x, e.z, 2.2, 0x7dff6b, 0.4);
      p.burst(e.x, 0.5, e.z, 10, 0x7dff6b, 5, 0.16, 0.4, 3);
    });
    bus.on('enemyAlerted', (e) => p.ring(e.x, e.z, 1.4, 0xff3a2a, 0.35));
    bus.on('telegraph', (e) => p.ring(e.x, e.z, e.kind === 'rain' ? 3 : 2.2, 0xffa43a, 0.4));
    bus.on('playerHurt', (e) => {
      p.burst(e.x, 1.3, e.z, 30, 0xff3a5a, 12, 0.22, 0.6, 4);
      this.shake = Math.max(this.shake, 0.9);
      this.flashColor(1, 0.1, 0.2, 0.45);
      this.kick(1, 0.02);
    });
    bus.on('shieldBlocked', (e) => {
      p.ring(e.x, e.z, 2.5, 0x6fd8ff, 0.4);
      p.burst(e.x, 1.3, e.z, 20, 0x6fd8ff, 9, 0.18, 0.4, 3);
      this.flashColor(0.4, 0.8, 1, 0.2);
    });
    bus.on('playerDied', (e) => {
      p.burst(e.x, 1.2, e.z, 90, 0xff3a5a, 18, 0.3, 1.1, 6);
      p.ring(e.x, e.z, 8, 0xff3a5a, 0.8);
      this.shake = 1.4;
      this.flashColor(1, 0.05, 0.1, 0.7);
    });
    bus.on('playerRespawned', (e) => {
      p.ring(e.x, e.z, 6, 0xffd23f, 0.7);
      p.burst(e.x, 1, e.z, 50, 0xffd23f, 12, 0.22, 0.8, 6);
      this.flashColor(1, 0.9, 0.4, 0.5);
    });
    bus.on('dash', (e) => {
      for (let i = 0; i < 10; i++) {
        p.spark(e.x + rnd(-0.4, 0.4), 0.8 + rnd(0, 0.8), e.z + rnd(-0.4, 0.4), -Math.cos(e.angle) * 5, rnd(0, 2), -Math.sin(e.angle) * 5, RAINBOW[i % 6]!, 0.2, 0.5, 2);
      }
      this.kick(0.5, 0.008);
    });
    bus.on('kick', (e) => {
      p.ring(e.x + Math.cos(e.angle) * 1.5, e.z + Math.sin(e.angle) * 1.5, 2.2, 0xffd23f, 0.25);
      if (e.hits > 0) this.shake = Math.max(this.shake, 0.55);
    });
    bus.on('reflect', (e) => {
      p.ring(e.x, e.z, 1.8, 0xffffff, 0.3, 1.2);
      p.burst(e.x, 1.3, e.z, 14, 0xffffff, 9, 0.18, 0.4, 2);
    });
    bus.on('bitCollected', (e) => p.burst(e.x, 1.2, e.z, 4, 0xffd23f, 4, 0.12, 0.3, 3));
    bus.on('reelsSpun', (e) => {
      if (e.kind === 'mixed') return;
      this.kick(e.kind === 'pair' ? 0.4 : 1.2, e.kind === 'pair' ? 0.004 : 0.01);
    });
    bus.on('streakEffect', (e) => {
      this.flashColor(((e.color >> 16) & 255) / 255, ((e.color >> 8) & 255) / 255, (e.color & 255) / 255, e.effect === 'buff' ? 0.4 : 0.22);
      this.shake = Math.max(this.shake, e.effect === 'buff' ? 0.8 : 0.3);
      if (e.effect === 'buff') this.wobble = 1.2;
    });
    bus.on('wingCleared', (e) => {
      p.ring(e.doorX, e.doorZ, 6, 0xffd23f, 0.8);
      p.burst(e.doorX, 1.5, e.doorZ, 60, 0xffd23f, 12, 0.22, 0.9, 6);
      this.shake = Math.max(this.shake, 0.6);
    });
    bus.on('checkpoint', (e) => p.ring(e.x, e.z, 3, 0x7dff6b, 0.7));
    bus.on('rouletteSpin', () => (this.shake = Math.max(this.shake, 0.4)));
    bus.on('rouletteWin', (e) => {
      p.burst(e.x, 1.5, e.z, 50, 0xffd23f, 12, 0.24, 0.9, 6);
      p.ring(e.x, e.z, 5, 0xffd23f, 0.7);
    });
    bus.on('levelCleared', () => {
      this.flashColor(1, 0.95, 0.7, 0.4);
      this.kick(1.2, 0.01);
    });
    bus.on('bossAppeared', () => {
      this.shake = 1.6;
      this.flashColor(0.6, 0.1, 1, 0.5);
      this.wobble = 2;
    });
    bus.on('casinoSpin', (e) => {
      if (e.result.kind !== 'mixed') this.flashColor(1, 0.85, 0.3, 0.3);
    });
  }

  private flashColor(r: number, g: number, b: number, a: number): void {
    this.flash.setRGB(r, g, b);
    this.flashAlpha = Math.max(this.flashAlpha, a);
  }

  private kick(hue: number, aberration: number): void {
    this.aberration = Math.max(this.aberration, aberration * 3);
    this.hueKick = Math.max(this.hueKick, hue * 0.4);
  }

  /** Applies the post-processing state; call once per frame. `heat` (0..1) is the current combo intensity. */
  update(dt: number, time: number, heat: number, extraHue: number): void {
    const u = this.post.fx.uniforms;
    this.shake *= Math.exp(-dt * 9);
    this.flashAlpha *= Math.exp(-dt * 6);
    this.aberration *= Math.exp(-dt * 7);
    this.hueKick *= Math.exp(-dt * 4);
    this.wobble *= Math.exp(-dt * 1.5);
    u.uTime!.value = time;
    u.uAberration!.value = 0.0015 + this.aberration + heat * 0.002;
    u.uHue!.value = Math.sin(time * 1.3) * this.hueKick * 0.6 + extraHue;
    u.uWobble!.value = this.wobble + heat * 0.35;
    u.uSaturation!.value = 1.12 + heat * 0.25;
    (u.uFlash!.value as unknown as number[])[0] = this.flash.r;
    (u.uFlash!.value as unknown as number[])[1] = this.flash.g;
    (u.uFlash!.value as unknown as number[])[2] = this.flash.b;
    (u.uFlash!.value as unknown as number[])[3] = this.flashAlpha;
    this.post.bloom.strength = 0.85 + heat * 0.5 + this.flashAlpha * 0.4;
  }
}
