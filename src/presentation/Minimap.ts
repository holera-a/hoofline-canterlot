import type { Texts } from './texts';
import type { RunSession } from '../application/RunSession';
import type { Level } from '../domain/world/Level';
import { h } from './dom';

const WIDTH = 230;
/** Same reach as the in-world blips of the Blueprint passive. */
const RANGE = 26;

/**
 * The Blueprint's floor plan: walls and doors of the whole level, the elevator, you, and every
 * enemy within range with an arrow for the direction it faces. Drawn on a canvas at ~12 fps.
 */
export class Minimap {
  readonly root: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly plan = document.createElement('canvas');
  private level: Level | null = null;
  private scale = 1;
  private acc = 0;
  private doorKey = '';

  constructor(parent: HTMLElement, tx: Texts) {
    this.root = h('div', 'minimap panel', '', parent);
    tx.bind(h('div', 'mm-title', '', this.root), () => `${tx.tr.t('hud.blueprint')} <em>[TAB]</em>`);
    this.canvas = h('canvas', 'mm-canvas', '', this.root) as HTMLCanvasElement;
    this.ctx = this.canvas.getContext('2d')!;
  }

  update(session: RunSession, dt: number): void {
    const world = session.world;
    const p = session.player;
    const on = !!world && p.hasBlueprint && p.blueprintOn && world.spec.kind === 'clear';
    this.root.hidden = !on;
    if (!on || !world) return;
    this.acc += dt;
    const doorKey = world.level.doors.map((d) => (d.open ? 1 : 0)).join('');
    if (world.level !== this.level || doorKey !== this.doorKey) this.rebuildPlan(world.level, doorKey);
    if (this.acc < 0.08) return;
    this.acc = 0;

    const { ctx, canvas, scale } = this;
    const L = world.level;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(this.plan, 0, 0);
    const sx = (x: number): number => (x + L.width / 2) * scale;
    const sz = (z: number): number => (z + L.height / 2) * scale;

    for (const e of world.enemies) {
      if (!e.alive || e.def.id === 'pinata' || e.def.id === 'goldPinata') continue;
      if (Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) > RANGE) continue;
      const alerted = e.alert === 'alerted';
      ctx.fillStyle = alerted ? '#ff3a2a' : e.alert === 'patrol' ? '#ffb347' : '#e8d8a0';
      const a = Math.atan2(e.facing.z, e.facing.x);
      const x = sx(e.pos.x);
      const y = sz(e.pos.z);
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * 5, y + Math.sin(a) * 5);
      ctx.lineTo(x + Math.cos(a + 2.5) * 3.6, y + Math.sin(a + 2.5) * 3.6);
      ctx.lineTo(x + Math.cos(a - 2.5) * 3.6, y + Math.sin(a - 2.5) * 3.6);
      ctx.closePath();
      ctx.fill();
    }
    // the player: a cream disc with an aim tick
    const px = sx(p.pos.x);
    const py = sz(p.pos.z);
    ctx.fillStyle = '#7dff9a';
    ctx.beginPath();
    ctx.arc(px, py, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7dff9a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + Math.cos(p.aim) * 9, py + Math.sin(p.aim) * 9);
    ctx.stroke();
  }

  /** Walls, doors and the elevator never move, so they are painted once into an offscreen canvas. */
  private rebuildPlan(level: Level, doorKey: string): void {
    this.level = level;
    this.doorKey = doorKey;
    this.scale = WIDTH / level.width;
    const w = Math.round(level.width * this.scale);
    const hgt = Math.round(level.height * this.scale);
    for (const c of [this.canvas, this.plan]) {
      c.width = w;
      c.height = hgt;
    }
    const g = this.plan.getContext('2d')!;
    g.fillStyle = 'rgba(18, 12, 9, 0.9)';
    g.fillRect(0, 0, w, hgt);
    const sx = (x: number): number => (x + level.width / 2) * this.scale;
    const sz = (z: number): number => (z + level.height / 2) * this.scale;
    g.fillStyle = 'rgba(201, 162, 75, 0.12)';
    for (const r of level.rooms) g.fillRect(sx(r.rect.minX), sz(r.rect.minZ), (r.rect.maxX - r.rect.minX) * this.scale, (r.rect.maxZ - r.rect.minZ) * this.scale);
    for (const prop of level.props) {
      g.fillStyle = prop.kind === 'wall' ? '#c9a24b' : 'rgba(239, 227, 196, 0.35)';
      const b = prop.box;
      g.fillRect(sx(b.minX), sz(b.minZ), Math.max(1.2, (b.maxX - b.minX) * this.scale), Math.max(1.2, (b.maxZ - b.minZ) * this.scale));
    }
    for (const d of level.doors) {
      if (d.open) continue;
      g.fillStyle = '#d0303f';
      const b = d.box;
      g.fillRect(sx(b.minX), sz(b.minZ), Math.max(2, (b.maxX - b.minX) * this.scale), Math.max(2, (b.maxZ - b.minZ) * this.scale));
    }
    g.strokeStyle = '#7dff6b';
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(sx(level.elevator.x), sz(level.elevator.z), 4.5, 0, Math.PI * 2);
    g.stroke();
  }
}
