import { Color } from 'three';
import type { EventBus } from '../../application/EventBus';
import type { EnemyId } from '../../domain/content/enemies';
import type { EntityViews } from './EntityViews';
import type { Gore } from './Gore';
import type { PostFx } from './post';
import type { Particles } from './particles';
import type { Sprites } from './sprites';
import { WEAPONS } from '../../domain/content/weapons';

const CONFETTI = [0xff4d8d, 0xffd23f, 0x4dd2ff, 0x7dff6b, 0xb96bff, 0xff8a1f];
const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
const PLAYER_BLOOD = 0xc4161f;

/** Blood colour of each creature (null = does not bleed: wood and candy). */
const BLOOD: Record<EnemyId, number | null> = {
  drone: 0xb3131f, mage: 0xb3131f, bomber: 0xb3131f, guard: 0xb3131f, ursa: 0x8a1018, sniper: 0xb3131f, medic: 0xb3131f, windigo: 0x9fd8ff, wolf: null, pinata: null, goldPinata: null, discord: 0x6b3a1e,
  pitBoss: 0xb3131f, bandit: null, chrysalis: 0x3fbf6a, decoy: null, postmare: null,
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
  /** Directional camera kick (recoil), in world units; decays quickly. */
  kickX = 0;
  kickZ = 0;
  private flash = new Color(1, 1, 1);
  private flashAlpha = 0;
  private aberration = 0;
  private hueKick = 0;

  constructor(bus: EventBus, particles: Particles, sprites: Sprites, private readonly post: PostFx, gore: Gore, entities: EntityViews) {
    const p = particles;

    bus.on('shot', (e) => {
      const dx = Math.cos(e.angle);
      const dz = Math.sin(e.angle);
      const w = WEAPONS[e.weapon];
      const mx = e.x + dx * 1.7;
      const mz = e.z + dz * 1.7;
      const heavy = e.weapon === 'shotgun' || e.weapon === 'cannon';
      this.muzzle = heavy ? 1 : 0.55;
      this.muzzleAt = { x: mx, z: mz };
      this.shake = Math.max(this.shake, e.weapon === 'shotgun' ? 0.35 : e.weapon === 'cannon' ? 0.5 : e.weapon === 'horn' ? 0.28 : 0.08);
      const kick = e.weapon === 'cannon' ? 0.9 : e.weapon === 'shotgun' ? 0.7 : e.weapon === 'smg' ? 0.09 : 0.14;
      this.kickX -= dx * kick;
      this.kickZ -= dz * kick;
      const px = -dz; // perpendicular, for ejecting casings sideways
      const pz = dx;
      const Y = 1.7;
      switch (e.weapon) {
        case 'shotgun':
          sprites.flash('star', mx, Y, mz, e.angle, 1.3, 3.8, 0xffb25a, 0.1, 2);
          sprites.flash('jet', mx - dx * 0.4, Y, mz - dz * 0.4, e.angle, 1.2, 7.5, 0xff7a2a, 0.12, 1.7);
          sprites.flash('round', mx, Y, mz, 0, 1.2, 3.2, 0xffe6b0, 0.08, 1.4);
          for (let i = 0; i < 9; i++) {
            const a = e.angle + rnd(-0.32, 0.32);
            const s = rnd(8, 20);
            p.spark(mx, Y, mz, Math.cos(a) * s, rnd(0, 2), Math.sin(a) * s, 0xffa23a, 0.14, rnd(0.18, 0.4), 4);
          }
          for (let i = 0; i < 3; i++) sprites.smoke(mx + dx * i * 0.8, 1.8, mz + dz * i * 0.8, dx * rnd(2, 5) + rnd(-1, 1), dz * rnd(2, 5) + rnd(-1, 1), 0.8, rnd(2.4, 3.6), rnd(0.5, 0.8), 0.5, 0.38);
          for (let i = 0; i < 2; i++) p.chunk(e.x + px * 0.5, 1.6, e.z + pz * 0.5, px * rnd(3, 6) + rnd(-1, 1), rnd(4, 7), pz * rnd(3, 6) + rnd(-1, 1), 0xb02a1e, 0.18, 2.2, 22);
          break;
        case 'smg':
          sprites.flash('star', mx, Y, mz, e.angle, 0.9, 2, 0xffe08a, 0.05, 1.8);
          sprites.flash('jet', mx, Y, mz, e.angle, 0.8, 3.4, 0xffd070, 0.05, 1.5);
          if (Math.random() < 0.6) p.chunk(e.x + px * 0.4, 1.6, e.z + pz * 0.4, px * rnd(2.5, 5) + rnd(-1, 1), rnd(3, 6), pz * rnd(2.5, 5) + rnd(-1, 1), 0xe0b040, 0.1, 1.6, 24);
          if (Math.random() < 0.3) sprites.smoke(mx, 1.8, mz, dx * 2 + rnd(-1, 1), dz * 2 + rnd(-1, 1), 0.5, 1.6, 0.45, 0.6, 0.25);
          break;
        case 'cannon':
          sprites.flash('star', mx, Y, mz, e.angle, 2, 6, 0xff8ad0, 0.16, 2);
          sprites.flash('round', mx, Y, mz, 0, 2.4, 5.5, 0xffd0f0, 0.14, 1.4);
          for (let i = 0; i < 34; i++) {
            const a = e.angle + rnd(-0.55, 0.55);
            const s = rnd(6, 24);
            p.chunk(mx, 1.8, mz, Math.cos(a) * s, rnd(2, 9), Math.sin(a) * s, CONFETTI[i % 6]!, rnd(0.12, 0.26), rnd(0.9, 1.8), 14);
          }
          for (let i = 0; i < 4; i++) sprites.smoke(mx + dx * i, 1.8, mz + dz * i, dx * rnd(3, 7) + rnd(-1.5, 1.5), dz * rnd(3, 7) + rnd(-1.5, 1.5), 1.2, rnd(3.5, 5), rnd(0.7, 1.1), 0.8, 0.45);
          break;
        case 'shoe':
          sprites.flash('round', mx, Y, mz, 0, 1.4, 3.4, 0xffd23f, 0.12, 1.6);
          sprites.flash('star', mx, Y, mz, e.angle, 0.9, 2.4, 0xfff0a0, 0.09, 1.6);
          for (let i = 0; i < 8; i++) p.spark(mx, Y, mz, rnd(-5, 5) + dx * 6, rnd(0, 3), rnd(-5, 5) + dz * 6, 0xffd23f, 0.12, rnd(0.25, 0.5), 3);
          break;
        default: // horn: magic
          sprites.flash('star', mx, Y, mz, e.angle, 0.9, 2.4, w.color, 0.08, 1.9);
          sprites.flash('round', mx, Y, mz, 0, 1.1, 2.6, w.color, 0.1, 1.3);
          for (let i = 0; i < 6; i++) p.spark(mx, Y, mz, dx * rnd(2, 9) + rnd(-3, 3), rnd(0, 3), dz * rnd(2, 9) + rnd(-3, 3), w.color, 0.1, rnd(0.2, 0.45), 2);
      }
    });
    bus.on('impact', (e) => {
      if (e.wall) {
        sprites.flash('round', e.x, 1.2, e.z, 0, 0.5, 1.9, 0xffe3a0, 0.12, 1.5);
        p.burst(e.x, 1.1, e.z, 6, 0xffe0a0, 7, 0.09, 0.25, 2);
        for (let i = 0; i < 5; i++) p.chunk(e.x, 1.1, e.z, rnd(-3, 3), rnd(0, 4), rnd(-3, 3), 0xb8aa94, 0.08, 0.5, 10);
        sprites.smoke(e.x, 1.3, e.z, rnd(-1, 1), rnd(-1, 1), 0.5, 1.8, 0.7, 0.7, 0.3);
        gore.splat(e.x, e.z, 0.12, 0x2a211a, 0, 0, 0); // scorch speck
      } else {
        sprites.flash('round', e.x, 1.3, e.z, 0, 0.5, 1.7, e.color, 0.1, 1.4);
        p.burst(e.x, 1.1, e.z, 4, e.color, 5, 0.1, 0.25, 2);
      }
    });
    bus.on('explosion', (e) => {
      sprites.flash('round', e.x, 1.5, e.z, 0, e.radius * 1.2, e.radius * 3.6, 0xffc060, 0.28, 2.1);
      sprites.flash('star', e.x, 1.6, e.z, 0, e.radius * 0.8, e.radius * 3, 0xfff0c0, 0.16, 2.2);
      for (let i = 0; i < 7; i++) {
        const a = rnd(0, 6.28);
        const d = rnd(0, e.radius * 0.8);
        sprites.smoke(e.x + Math.cos(a) * d, 1.9, e.z + Math.sin(a) * d, Math.cos(a) * rnd(1, 4), Math.sin(a) * rnd(1, 4), 1.4, rnd(e.radius * 1.4, e.radius * 2.4), rnd(0.9, 1.5), 0.3, 0.55);
      }
      p.burst(e.x, 1, e.z, 40, 0xffa23a, e.radius * 4.2, 0.22, 0.6, 5);
      p.burst(e.x, 1, e.z, 14, 0xfff2c0, e.radius * 3, 0.3, 0.35, 3);
      p.ring(e.x, e.z, e.radius * 1.15, 0xffc070, 0.4);
      for (let i = 0; i < 16; i++) p.chunk(e.x, 1, e.z, rnd(-8, 8), rnd(3, 11), rnd(-8, 8), 0x2a2420, rnd(0.15, 0.3), rnd(0.6, 1.4), 18);
      gore.splat(e.x, e.z, e.radius * 0.9, 0x2a211a, 0, 0, 10); // scorch mark
      this.muzzle = Math.max(this.muzzle, 1.4);
      this.muzzleAt = { x: e.x, z: e.z };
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
      sprites.flash('round', e.x, 1.5, e.z, 0, 0.5, e.crit ? 2.4 : 1.4, e.crit ? 0xffe14d : 0xffffff, 0.09, 1.5);
      if (e.crit) p.burst(e.x, 1.6, e.z, 8, 0xffe14d, 7, 0.12, 0.3, 3);
      if (!e.killed) this.shake = Math.max(this.shake, 0.12);
    });
    bus.on('enemyKilled', (e) => {
      const rig = entities.rigOf(e.id);
      const blood = BLOOD[e.enemy];
      const isPinata = e.enemy === 'pinata' || e.enemy === 'goldPinata';
      const heavyBody = e.enemy === 'discord' || e.enemy === 'wolf' || e.enemy === 'ursa';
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
      sprites.flash('star', e.x, 1.6, e.z, 0, 0.8, heavyBody ? 5 : e.heavy ? 3.6 : 2.6, 0xffffff, 0.13, 1.5);
      if (!isPinata) sprites.smoke(e.x, 1.4, e.z, rnd(-1, 1), rnd(-1, 1), 0.8, heavyBody ? 4 : 2.4, 0.8, 0.55, 0.3);
      p.ring(e.x, e.z, heavyBody ? 3.5 : 2, blood ?? 0xcfae7a, 0.35);
      this.shake = Math.max(this.shake, heavyBody ? 0.8 : e.heavy ? 0.5 : 0.3);
      this.kick(0.35 + Math.min(e.combo, 20) * 0.02, 0.004);
    });
    bus.on('enemySpawned', (e) => {
      p.ring(e.x, e.z, 2.2, 0x7dff6b, 0.4);
      p.burst(e.x, 0.5, e.z, 10, 0x7dff6b, 5, 0.14, 0.4, 3);
    });
    bus.on('enemyShot', (e) => {
      sprites.flash('round', e.x, 1.4, e.z, 0, 0.6, 1.8, 0xff8a4a, 0.1, 1.4);
      p.burst(e.x, 1.3, e.z, 3, 0xff8a4a, 4, 0.08, 0.2, 1);
    });
    bus.on('enemyAlerted', (e) => p.ring(e.x, e.z, 1.4, 0xff5a3a, 0.35));
    bus.on('telegraph', (e) => {
      if (e.kind === 'blink') { p.ring(e.x, e.z, 2.4, 0x9fd8ff, 0.45); p.burst(e.x, 1, e.z, 14, 0xdff6ff, 5, 0.14, 0.5, 2); }
      else if (e.kind === 'snipe') sprites.flash('round', e.x, 1.6, e.z, 0, 0.5, 1.4, 0xff3a2a, 0.2, 1.4);
      else if (e.kind === 'slam') { p.ring(e.x, e.z, 3.8, 0xffa43a, 0.95); sprites.flash('round', e.x, 0.4, e.z, 0, 0.9, 3.2, 0xffa43a, 0.4, 1.4); }
      else if (e.kind === 'shift') { p.ring(e.x, e.z, 6, 0xb26cff, 0.7); this.shake = Math.max(this.shake, 0.5); }
      else if (e.kind === 'fuse') sprites.flash('round', e.x, 1.5, e.z, 0, 0.8, 2.2, 0xff8a2a, 0.3, 1.6);
      else p.ring(e.x, e.z, e.kind === 'rain' ? 3 : 2.2, 0xffa43a, 0.4);
    });
    bus.on('doorSlam', (e) => {
      p.burst(e.x, 1.2, e.z, 18, 0xd9c8a8, 6, 0.16, 0.5, 3);
      p.ring(e.x, e.z, 3.2, 0xffe3a0, 0.3);
      this.shake = Math.max(this.shake, e.hits > 0 ? 0.9 : 0.4);
      if (e.hits > 0) this.kick(0.8, 0.012);
    });
    bus.on('blinked', (e) => {
      p.burst(e.toX, 1, e.toZ, 14, 0xdff6ff, 6, 0.14, 0.5, 2);
      p.ring(e.toX, e.toZ, 2, 0x9fd8ff, 0.4);
    });
    bus.on('enemyHealed', (e) => {
      const steps = 8;
      for (let i = 0; i <= steps; i++) {
        const f = i / steps;
        p.burst(e.x + (e.tx - e.x) * f, 1.6, e.z + (e.tz - e.z) * f, 1, 0x7dff9a, 1.5, 0.1, 0.5, 0);
      }
      p.ring(e.tx, e.tz, 1.8, 0x7dff9a, 0.45);
    });
    bus.on('coverShifted', (e) => {
      for (const s of e.spots) {
        p.ring(s.x, s.z, 3.2, 0xb26cff, 0.5);
        p.burst(s.x, 0.4, s.z, 14, 0xd9c8a8, 5, 0.2, 0.6, 2);
      }
      this.shake = Math.max(this.shake, 1);
    });
    bus.on('appleDropped', (e) => p.ring(e.x, e.z, 1.6, 0xff4a5a, 0.35));
    bus.on('appleEaten', (e) => {
      p.burst(e.x, 1.2, e.z, 18, 0xff4a5a, 5, 0.15, 0.5, 3);
      p.burst(e.x, 1.4, e.z, 10, 0x7dff6b, 4, 0.12, 0.45, 2);
      p.ring(e.x, e.z, 2.6, 0x7dff6b, 0.45);
      this.flashColor(0.1, 0.9, 0.3, 0.18);
    });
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
      sprites.flash('jet', e.x, 1.0, e.z, e.angle + Math.PI, 0.6, 7, 0xefe3c4, 0.22, 0.8);
      for (let i = 0; i < 3; i++) sprites.smoke(e.x + rnd(-0.4, 0.4), 0.5, e.z + rnd(-0.4, 0.4), -Math.cos(e.angle) * rnd(1, 3), -Math.sin(e.angle) * rnd(1, 3), 0.7, 2.2, 0.55, 0.7, 0.3);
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
      if (e.kind === 'jackpot' || e.kind === 'alicorn') entities.celebrate(); // Lucky hops for joy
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
      entities.celebrate();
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
    this.aberration = Math.max(this.aberration, aberration * 1.1);
    this.hueKick = Math.max(this.hueKick, hue * 0.12);
  }

  /** Applies the post-processing state; call once per frame. `heat` (0..1) is the current combo intensity. */
  update(dt: number, time: number, heat: number): void {
    const u = this.post.fx.uniforms;
    this.shake *= Math.exp(-dt * 9);
    this.muzzle *= Math.exp(-dt * 22);
    const kd = Math.exp(-dt * 11);
    this.kickX *= kd;
    this.kickZ *= kd;
    this.flashAlpha *= Math.exp(-dt * 6);
    this.aberration *= Math.exp(-dt * 7);
    this.hueKick *= Math.exp(-dt * 4);
    u.uTime!.value = time;
    u.uAberration!.value = 0.0004 + this.aberration + heat * 0.0008;
    u.uHue!.value = Math.sin(time * 1.3) * this.hueKick;
    u.uWobble!.value = heat * 0.2;
    u.uSaturation!.value = 1.1 + heat * 0.12;
    (u.uFlash!.value as unknown as number[])[0] = this.flash.r;
    (u.uFlash!.value as unknown as number[])[1] = this.flash.g;
    (u.uFlash!.value as unknown as number[])[2] = this.flash.b;
    (u.uFlash!.value as unknown as number[])[3] = this.flashAlpha;
    this.post.bloom.strength = 0.32 + heat * 0.2 + this.flashAlpha * 0.3;
  }
}
