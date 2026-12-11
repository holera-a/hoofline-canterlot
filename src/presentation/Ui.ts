import type { EventBus } from '../application/EventBus';
import type { AudioPort, FrameView, ScenePort } from '../application/ports';
import type { RunSession } from '../application/RunSession';
import { CasinoView } from './CasinoView';
import { Crosshair } from './Crosshair';
import { h } from './dom';
import { Hud } from './Hud';
import { StoryView } from './StoryView';
import { Screens, type LaunchOptions } from './Screens';

/** Presentation root: owns the HUD and all screens, refreshed every frame. */
export class Ui implements FrameView {
  private readonly hud: Hud;
  private readonly screens: Screens;
  private readonly casino: CasinoView;
  private readonly story: StoryView;
  private readonly overlay: HTMLElement;
  private readonly crosshair: Crosshair;

  constructor(container: HTMLElement, bus: EventBus, private readonly session: RunSession, scene: ScenePort, audio: AudioPort, launch: LaunchOptions) {
    this.overlay = h('div', 'ui-root', '', container);
    this.hud = new Hud(this.overlay, bus, scene);
    this.screens = new Screens(this.overlay, bus, session, audio, launch);
    this.casino = new CasinoView(this.overlay, session, audio);
    this.story = new StoryView(this.overlay, session, audio);
    this.crosshair = new Crosshair(this.overlay, bus, session);
  }

  update(session: RunSession, realDt: number): void {
    const inLevel = session.phase === 'level' || session.phase === 'gameOver';
    this.hud.root.hidden = !inLevel || !session.world;
    if (!this.hud.root.hidden) this.hud.update(session, realDt);
    this.screens.update();
    this.casino.update(realDt);
    this.story.update(realDt);
    this.crosshair.update(realDt);
    this.overlay.dataset.phase = this.session.phase;
  }
}
