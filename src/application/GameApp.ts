import { clamp } from '../domain/math/geometry';
import { Autopilot } from './Autopilot';
import type { EventBus } from './EventBus';
import { IDLE_INTENT, type PlayerIntent } from './PlayerIntent';
import type { AudioPort, FrameView, InputPort, InputState, ScenePort } from './ports';
import type { RunSession } from './RunSession';
import type { TimeScale } from './TimeScale';

export interface GameAppDeps {
  bus: EventBus;
  session: RunSession;
  input: InputPort;
  scene: ScenePort;
  audio: AudioPort;
  timeScale: TimeScale;
  views: FrameView[];
}

/**
 * The frame loop. It does NOT know what draws or what listens: it only
 * connects the ports.  poll input -> build intent -> advance the simulation ->
 * refresh the views.
 */
export class GameApp {
  private readonly autopilot = new Autopilot();
  private last = 0;
  private lastPointer = { x: 0, z: 0 };

  constructor(private readonly deps: GameAppDeps) {
    if (deps.session.save.muted) deps.audio.toggleMute(); // restore the saved preference
  }

  /** Call once per animation frame with a millisecond timestamp. */
  frame(nowMs: number): void {
    const { session, input, audio, timeScale, views } = this.deps;
    const realDt = this.last === 0 ? 1 / 60 : clamp((nowMs - this.last) / 1000, 0, 0.05);
    this.last = nowMs;

    const state = input.poll();
    this.handleGlobalKeys(state);

    const simDt = session.paused ? 0 : timeScale.update(realDt);
    session.update(simDt, this.buildIntent(state, simDt));

    this.updateMusic();
    for (const view of views) view.update(session, realDt, simDt);
    void audio;
  }

  private handleGlobalKeys(s: InputState): void {
    const { session, audio } = this.deps;
    if (s.mute) session.rememberMuted(audio.toggleMute());
    if (s.pause) session.togglePause();
    if (s.map && session.player.hasBlueprint) session.player.blueprintOn = !session.player.blueprintOn;
    if (s.restart && !session.attract && (session.phase === 'level' || session.phase === 'gameOver' || session.phase === 'victory')) {
      session.startRun(session.mode);
    }
    if (s.cheat) session.cheat(s.cheat);
  }

  private buildIntent(s: InputState, dt: number): PlayerIntent {
    const { session, scene } = this.deps;
    const world = session.world;
    if (!world) return IDLE_INTENT;

    if (session.attract) return this.autopilot.intent(world, dt);
    if (session.phase !== 'level') return IDLE_INTENT;

    let aim = s.aimWorld;
    if (!aim) aim = scene.pointerToWorld(s.pointerNdcX, s.pointerNdcY);
    if (aim) this.lastPointer = { x: aim.x, z: aim.z };
    return {
      moveX: s.moveX, moveZ: s.moveZ, aimX: this.lastPointer.x, aimZ: this.lastPointer.z,
      fire: s.fire, dash: s.dash, kick: s.kick,
      weaponSlot: s.weaponSlot, weaponCycle: s.weaponCycle, swapWeapon: s.swapWeapon,
    };
  }

  private updateMusic(): void {
    const { session, audio } = this.deps;
    switch (session.phase) {
      case 'menu':
      case 'story':
        audio.setMusic('menu', 0.2);
        break;
      case 'level': {
        const combo = session.combo.count;
        audio.setMusic('combat', clamp(combo / 18, 0, 1));
        break;
      }
      case 'casino':
        audio.setMusic('casino', 0.4);
        break;
      case 'gameOver':
        audio.setMusic('off', 0);
        break;
      case 'victory':
        audio.setMusic('casino', 1);
        break;
    }
  }
}
