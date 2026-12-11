import type { AudioPort } from '../application/ports';
import type { RunSession } from '../application/RunSession';
import { h } from './dom';

/**
 * A small debug panel (key ` or F10, any time): unlock and level up every weapon, money, god mode,
 * heal, skip the floor, go straight to the casino, or start at any floor. Opening it once enables
 * the cheats for this session (they normally need ?demo).
 */
export class DebugPanel {
  private readonly root: HTMLElement;
  private readonly status: HTMLElement;

  constructor(parent: HTMLElement, private readonly session: RunSession, private readonly audio: AudioPort) {
    this.root = h('div', 'debug-panel', '', parent);
    this.root.hidden = true;
    h('div', 'debug-title', 'DEBUG <em>[ ` / F10 ]</em>', this.root);
    const grid = h('div', 'debug-grid', '', this.root);
    const btn = (label: string, run: () => void): void => {
      h('button', 'debug-btn', label, grid).addEventListener('click', () => {
        run();
        this.audio.play('uiClick');
        this.refresh();
      });
    };
    btn('All weapons', () => session.cheat('weapons'));
    btn('Weapons +1 level', () => session.cheat('levelup'));
    btn('+300 bits', () => session.cheat('bits'));
    btn('God mode', () => session.cheat('god'));
    btn('Heal', () => session.cheat('heal'));
    btn('Skip floor', () => session.cheat('skip'));
    btn('To the casino', () => session.cheat('elevator'));
    const floors = h('div', 'debug-floors', '<span>Start at floor</span>', this.root);
    for (let f = 1; f <= 5; f++) {
      h('button', 'debug-btn small', String(f), floors).addEventListener('click', () => {
        session.debugStartAt(f);
        this.audio.play('uiClick');
        this.refresh();
      });
    }
    this.status = h('div', 'debug-status', '', this.root);
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'Backquote' && e.code !== 'F10') return;
      e.preventDefault();
      this.toggle();
    });
  }

  private toggle(): void {
    this.root.hidden = !this.root.hidden;
    if (!this.root.hidden) {
      this.session.debugEnabled = true;
      this.refresh();
    }
  }

  private refresh(): void {
    const s = this.session;
    const p = s.player;
    this.status.textContent = `phase ${s.phase} · floor ${s.levelIndex} · bits ${Math.floor(p.bits)} · god ${s.demoGod ? 'ON' : 'off'} · weapons ${p.ownedWeapons().map((w) => `${w}:${p.weaponLevel(w)}`).join(' ')}`;
  }
}
