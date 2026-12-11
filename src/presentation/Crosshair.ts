import type { EventBus } from '../application/EventBus';
import type { RunSession } from '../application/RunSession';
import { WEAPONS } from '../domain/content/weapons';
import { hex } from './dom';

/**
 * Custom aiming reticle that replaces the system cursor during a level: four brass ticks that
 * kick outward with every shot (more for heavy weapons) and a dash-ready ring.
 */
export class Crosshair {
  private readonly el: HTMLElement;
  private readonly ring: SVGCircleElement;
  private kick = 0;
  private x = -100;
  private y = -100;

  constructor(parent: HTMLElement, bus: EventBus, private readonly session: RunSession) {
    this.el = document.createElement('div');
    this.el.className = 'crosshair';
    this.el.innerHTML =
      '<svg viewBox="-32 -32 64 64"><circle class="xr-ring" r="22" fill="none" stroke-width="2" stroke-dasharray="138" /><g class="xr-ticks">' +
      '<path d="M0-18v-9M0 18v9M-18 0h-9M18 0h9"/></g><circle r="1.8" class="xr-dot"/></svg>';
    parent.appendChild(this.el);
    this.ring = this.el.querySelector('.xr-ring') as unknown as SVGCircleElement;
    window.addEventListener('pointermove', (e) => {
      this.x = e.clientX;
      this.y = e.clientY;
    });
    bus.on('shot', (e) => {
      const w = WEAPONS[e.weapon];
      this.kick = Math.min(1, this.kick + 0.25 + w.shake * 1.2);
      this.el.style.setProperty('--xc', hex(w.color));
    });
    bus.on('playerHurt', () => (this.kick = 1));
  }

  update(dt: number): void {
    const s = this.session;
    const show = s.phase === 'level' && !!s.world && s.world.player.alive && !s.paused && s.world.phase !== 'intro';
    this.el.hidden = !show;
    document.body.classList.toggle('aiming', show);
    if (!show) return;
    this.kick *= Math.exp(-dt * 12);
    const p = s.world!.player;
    const ready = p.dashCooldown <= 0;
    const fill = ready ? 1 : 1 - Math.min(1, p.dashCooldown / 1.2);
    this.ring.style.strokeDashoffset = `${138 * (1 - fill)}`;
    this.el.classList.toggle('ready', ready);
    this.el.style.transform = `translate(${this.x}px, ${this.y}px)`;
    this.el.style.setProperty('--k', `${this.kick}`);
  }
}
