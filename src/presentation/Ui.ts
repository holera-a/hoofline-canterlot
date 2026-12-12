import type { EventBus } from '../application/EventBus';
import type { AudioPort, FrameView, ScenePort, Translator } from '../application/ports';
import { Texts } from './texts';
import type { RunSession } from '../application/RunSession';
import { CasinoView } from './CasinoView';
import { Crosshair } from './Crosshair';
import { ElevatorTransition } from './ElevatorTransition';
import { SettingsView } from './SettingsView';
import { DebugPanel } from './DebugPanel';
import { h } from './dom';
import { Hud } from './Hud';
import { BossTalkView } from './BossTalkView';
import { StoryView } from './StoryView';
import { Screens, type LaunchOptions } from './Screens';

/** Presentation root: owns the HUD and all screens, refreshed every frame. */
export class Ui implements FrameView {
  private readonly hud: Hud;
  private readonly screens: Screens;
  private readonly casino: CasinoView;
  private readonly story: StoryView;
  private readonly bossTalk: BossTalkView;
  private readonly overlay: HTMLElement;
  private readonly crosshair: Crosshair;
  private readonly lift: ElevatorTransition;
  private readonly settings: SettingsView;

  constructor(container: HTMLElement, bus: EventBus, private readonly session: RunSession, scene: ScenePort, audio: AudioPort, launch: LaunchOptions, translator: Translator) {
    this.overlay = h('div', 'ui-root', '', container);
    const tx = new Texts(translator);
    this.hud = new Hud(this.overlay, bus, scene, tx);
    this.settings = new SettingsView(this.overlay, session, audio, tx);
    new DebugPanel(this.overlay, session, audio);
    this.screens = new Screens(this.overlay, bus, session, audio, launch, tx, this.settings);
    this.lift = new ElevatorTransition(this.overlay, audio, tx);
    this.casino = new CasinoView(this.overlay, session, audio, tx, this.lift);
    // the golden elevator: doors close when the player steps in, open on the next scene
    bus.on('elevatorEntered', () => this.lift.close());
    bus.on('phaseChanged', (e) => {
      if (e.phase === 'casino') this.lift.arrive(translator.t('casino.signPlain'));
      else if (e.phase === 'story' || e.phase === 'victory') this.lift.arrive(translator.t('lift.home'));
    });
    this.story = new StoryView(this.overlay, session, audio, tx);
    this.bossTalk = new BossTalkView(this.overlay, session, audio, tx);
    this.crosshair = new Crosshair(this.overlay, bus, session);
  }

  update(session: RunSession, realDt: number): void {
    const inLevel = session.phase === 'level' || session.phase === 'gameOver';
    this.hud.root.hidden = !inLevel || !session.world;
    if (!this.hud.root.hidden) this.hud.update(session, realDt);
    this.screens.update();
    this.casino.update(realDt);
    this.story.update(realDt);
    this.bossTalk.update(realDt);
    this.crosshair.update(realDt);
    this.overlay.dataset.phase = this.session.phase;
  }
}
