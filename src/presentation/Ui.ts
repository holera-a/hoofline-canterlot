import type { EventBus } from '../application/EventBus';
import type { AudioPort, FrameView, ScenePort } from '../application/ports';
import type { RunSession } from '../application/RunSession';
import { CasinoView } from './CasinoView';
import { h } from './dom';
import { Hud } from './Hud';
import { Screens, type LaunchOptions } from './Screens';

/** Presentation root: owns the HUD and all screens, refreshed every frame. */
export class Ui implements FrameView {
  private readonly hud: Hud;
  private readonly screens: Screens;
  private readonly casino: CasinoView;
  private readonly overlay: HTMLElement;

  constructor(container: HTMLElement, bus: EventBus, private readonly session: RunSession, scene: ScenePort, audio: AudioPort, launch: LaunchOptions) {
    this.overlay = h('div', 'ui-root', '', container);
    this.hud = new Hud(this.overlay, bus, scene);
    this.screens = new Screens(this.overlay, bus, session, audio, launch);
    this.casino = new CasinoView(this.overlay, session, audio);
  }

  update(session: RunSession, realDt: number): void {
    const inLevel = session.phase === 'level' || session.phase === 'gameOver';
    this.hud.root.hidden = !inLevel || !session.world;
    if (!this.hud.root.hidden) this.hud.update(session, realDt);
    this.screens.update();
    this.casino.update(realDt);
    this.overlay.dataset.phase = this.session.phase;
  }
}
