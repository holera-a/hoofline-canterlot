import { Color } from 'three';
import type { EventBus } from '../../application/EventBus';
import type { EnemyId } from '../../domain/content/enemies';
import type { EntityViews } from './EntityViews';
import type { Gore } from './Gore';
import type { PostFx } from './post';
import type { Particles } from './particles';

const CONFETTI = [0xff4d8d, 0xffd23f, 0x4dd2ff, 0x7dff6b, 0xb96bff, 0xff8a1f];
const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
const PLAYER_BLOOD = 0xc4161f;

/** Blood colour of each creature (null = does not bleed: wood and candy). */
const BLOOD: Record<EnemyId, number | null> = {
  drone: 0xb3131f, mage: 0xb3131f, wolf: null, pinata: null, goldPinata: null, discord: 0x6b3a1e,
};

/**
 * Event listeners that turn simulation events into pixels: blood, gibs, particles, screen
 * shake, flashes and post-processing kicks. (Observer pattern: the simulation never calls
 * this class, it only announces events on the bus.)
 */
export class Effects {
  /** Current camera shake amount in world units; the camera rig reads it. */
  shake = 0;
  /** 0..1 muzzle flash brightness for the scene's flash light. */
  muzzle = 0;
  muzzleAt = { x: 0, z: 0 };
  private flash = new Color(1, 1, 1);
  private flashAlpha = 0;
  private aberration = 0;
  private hueKick = 0;

  constructor(bus: EventBus, particles: Particles, private readonly post: PostFx, gore: Gore, entities: EntityViews) {
    const p = particles;

    bus.on('shot', (e) => {
      const dx = Math.cos(e.angle);
      const dz = Math.sin(e.angle);
      p.burst(e.x + dx, 1.4, e.z + dz, 4, 0xffd9a0, 6, 0.1, 0.18, 1);
      this.muzzle = e.weapon === 'shotgun' || e.weapon === 'cannon' ? 1 : 0.55;
      this.muzzleAt = { x: e.x + dx * 1.5, z: e.z + dz * 1.5 };
      this.shake = Math.max(this.shake, e.weapon === 'shotgun' ? 0.35 : e.weapon === 'cannon' ? 0.5 : 0.08);
    });
    bus.on('impact', (e) => {
      p.burst(e.x, 1.1, e.z, e.wall ? 4 : 5, e.wall ? 0xffe0a0 : e.color, 5, 0.1, 0.25, 2);
      if (e.wall) {
        // plaster dust
        for (let i = 0; i < 4; i++) p.chunk(e.x, 1.1, e.z, rnd(-2, 2), rnd(0, 3), rnd(-2, 2), 0xb8aa94, 0.08, 0.5, 10);
      }
    });
    bus.on('explosion', (e) => {
      p.burst(e.x, 1, e.z, 40, 0xffa23a, e.radius * 4.2, 0.24, 0.6, 5);
      p.burst(e.x, 1, e.z, 14, 0xfff2c0, e.radius * 3, 0.3, 0.35, 3);
      p.ring(e.x, e.z, e.radius, 0xffa23a, 0.45);
      for (let i = 0; i < 16; i++) p.chunk(e.x, 1, e.z, rnd(-8, 8), rnd(3, 11), rnd(-8, 8), 0x2a2420, rnd(0.15, 0.3), rnd(0.6, 1.4), 18);
      gore.splat(e.x, e.z, e.radius * 0.9, 0x1a1512, 0, 0, 10); // scorch mark
      this.shake = Math.max(this.shake, e.hostile ? 0.7 : 1.0);
      this.kick(0.8, 0.012);
    });
    bus.on('enemyHit', (e) => {
      const blood = BLOOD[e.enemy];
      if (blood !== null) {
        gore.spray(e.x, 1.3, e.z, e.dirX, e.dirZ, e.crit ? 14 : 7, blood);
        gore.splat(e.x + e.dirX * rnd(0.6, 2.2), e.z + e.dirZ * rnd(0.6, 2.2), rnd(0.2, 0.5), blood, e.dirX, e.dirZ, 3);
      } else if (e.enemy === 'wolf') {
        for (let i = 0; i < 6; i++) p.chunk(e.x, 1.3, e.z, rnd(-5, 5), rnd(1, 6), rnd(-5, 5), 0x8a6238, rnd(0.08, 0.2), 0.8, 20);
      } else {
        for (let i = 0; i < 4; i++) p.chunk(e.x, 1.3, e.z, rnd(-4, 4), rnd(2, 6), rnd(-4, 4), CONFETTI[i % 6]!, 0.14, 1);
      }
      if (e.crit) p.burst(e.x, 1.6, e.z, 8, 0xffe14d, 7, 0.12, 0.3, 3);
      if (!e.killed) this.shake = Math.max(this.shake, 0.12);
    });
    bus.on('enemyKilled', (e) => {
      const rig = entities.rigOf(e.id);
      const blood = BLOOD[e.enemy];
      const isPinata = e.enemy === 'pinata' || e.enemy === 'goldPinata';
      const heavyBody = e.enemy === 'discord' || e.enemy === 'wolf';
      if (isPinata) {
        const base = e.enemy === 'goldPinata' ? 0xffd23f : 0xff6ad5;
        p.burst(e.x, 1.2, e.z, 16, base, 8, 0.2, 0.6, 4);
        for (let i = 0; i < 40; i++) {
          const a = Math.atan2(e.dirZ, e.dirX) + rnd(-1.2, 1.2);
          const s = rnd(3, 13);
          p.chunk(e.x, 1.2, e.z, Math.cos(a) * s, rnd(4, 11), Math.sin(a) * s, CONFETTI[i % 6]!, rnd(0.14, 0.3), rnd(1, 2.2));
        }
      } else if (rig) {
        gore.dismember(rig, e.x, e.z, e.dirX || rnd(-1, 1), e.dirZ || rnd(-1, 1), e.heavy || e.enemy === 'discord');
        if (blood === null) {
          for (let i = 0; i < 30; i++) p.chunk(e.x, 1.2, e.z, rnd(-8, 8), rnd(2, 9), rnd(-8, 8), i % 3 ? 0x8a6238 : 0x5a3d22, rnd(0.1, 0.26), rnd(0.8, 1.6), 20);
        }
      }
      p.ring(e.x, e.z, heavyBody ? 3.5 : 2, blood ?? 0xcfae7a, 0.35);
      this.shake = Math.max(this.shake, heavyBody ? 0.8 : e.heavy ? 0.5 : 0.3);
      this.kick(0.35 + Math.min(e.combo, 20) * 0.02, 0.004);
    });
    bus.on('enemySpawned', (e) => {
      p.ring(e.x, e.z, 2.2, 0x7dff6b, 0.4);
      p.burst(e.x, 0.5, e.z, 10, 0x7dff6b, 5, 0.14, 0.4, 3);
    });
    bus.on('enemyAlerted', (e) => p.ring(e.x, e.z, 1.4, 0xff5a3a, 0.35));
    bus.on('telegraph', (e) => p.ring(e.x, e.z, e.kind === 'rain' ? 3 : 2.2, 0xffa43a, 0.4));
    bus.on('playerHurt', (e) => {
      gore.spray(e.x, 1.3, e.z, rnd(-1, 1), rnd(-1, 1), 16, PLAYER_BLOOD, 1.1);
      gore.splat(e.x, e.z, 0.9, PLAYER_BLOOD, 0, 0, 6);
      this.shake = Math.max(this.shake, 0.9);
      this.flashColor(0.8, 0.02, 0.06, 0.45);
      this.kick(1, 0.02);
    });
    bus.on('shieldBlocked', (e) => {
      p.ring(e.x, e.z, 2.5, 0x6fd8ff, 0.4);
      p.burst(e.x, 1.3, e.z, 20, 0x6fd8ff, 9, 0.18, 0.4, 3);
      this.flashColor(0.4, 0.8, 1, 0.2);
    });
    bus.on('playerDied', (e) => {
      gore.dismember(entities.playerRig, e.x, e.z, rnd(-1, 1), rnd(-1, 1), true);
      p.ring(e.x, e.z, 8, 0x7a0c14, 0.8);
      this.shake = 1.4;
      this.flashColor(0.7, 0.02, 0.05, 0.7);
    });
    bus.on('playerRespawned', (e) => {
      p.ring(e.x, e.z, 6, 0xffd23f, 0.7);
      p.burst(e.x, 1, e.z, 50, 0xffd23f, 12, 0.22, 0.8, 6);
      this.flashColor(1, 0.9, 0.4, 0.5);
    });
    bus.on('dash', (e) => {
      for (let i = 0; i < 8; i++) {
        p.spark(e.x + rnd(-0.4, 0.4), 0.8 + rnd(0, 0.8), e.z + rnd(-0.4, 0.4), -Math.cos(e.angle) * 5, rnd(0, 2), -Math.sin(e.angle) * 5, CONFETTI[i % 6]!, 0.16, 0.45, 2);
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
      this.flashColor(((e.color >> 16) & 255) / 255, ((e.color >> 8) & 255) / 255, (e.color & 255) / 255, e.effect === 'buff' ? 0.3 : 0.16);
      this.shake = Math.max(this.shake, e.effect === 'buff' ? 0.8 : 0.3);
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
      this.flashColor(1, 0.95, 0.7, 0.3);
      this.kick(1.2, 0.01);
    });
    bus.on('bossAppeared', () => {
      this.shake = 1.6;
      this.flashColor(0.5, 0.1, 0.8, 0.35);
    });
    bus.on('casinoSpin', (e) => {
      if (e.result.kind !== 'mixed') this.flashColor(1, 0.85, 0.3, 0.25);
    });
  }

  private flashColor(r: number, g: number, b: number, a: number): void {
    this.flash.setRGB(r, g, b);
    this.flashAlpha = Math.max(this.flashAlpha, a);
  }

  private kick(hue: number, aberration: number): void {
    this.aberration = Math.max(this.aberration, aberration * 2.2);
    this.hueKick = Math.max(this.hueKick, hue * 0.12);
  }

  /** Applies the post-processing state; call once per frame. `heat` (0..1) is the current combo intensity. */
  update(dt: number, time: number, heat: number): void {
    const u = this.post.fx.uniforms;
    this.shake *= Math.exp(-dt * 9);
    this.muzzle *= Math.exp(-dt * 22);
    this.flashAlpha *= Math.exp(-dt * 6);
    this.aberration *= Math.exp(-dt * 7);
    this.hueKick *= Math.exp(-dt * 4);
    u.uTime!.value = time;
    u.uAberration!.value = 0.0007 + this.aberration + heat * 0.0012;
    u.uHue!.value = Math.sin(time * 1.3) * this.hueKick;
    u.uWobble!.value = heat * 0.2;
    u.uSaturation!.value = 1.0 + heat * 0.12;
    (u.uFlash!.value as unknown as number[])[0] = this.flash.r;
    (u.uFlash!.value as unknown as number[])[1] = this.flash.g;
    (u.uFlash!.value as unknown as number[])[2] = this.flash.b;
    (u.uFlash!.value as unknown as number[])[3] = this.flashAlpha;
    this.post.bloom.strength = 0.32 + heat * 0.2 + this.flashAlpha * 0.3;
  }
}
