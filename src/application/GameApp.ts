import { clamp } from '../domain/math/geometry';
import { BOSS_CUE, ENDING_CUE, homeCue, pickFightCue, type LicensedCue } from '../domain/rules/soundtrack';
import { Autopilot } from './Autopilot';
import type { EventBus } from './EventBus';
import { IDLE_INTENT, type PlayerIntent } from './PlayerIntent';
import type { AudioPort, FrameView, InputPort, InputState, MusicTrack, ScenePort } from './ports';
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
    const walkingAtHome = session.phase === 'story' && !session.storyDialogue;
    if (session.phase !== 'level' && !walkingAtHome) return IDLE_INTENT;

    let aim = s.aimWorld;
    if (!aim) aim = scene.pointerToWorld(s.pointerNdcX, s.pointerNdcY);
    if (aim) this.lastPointer = { x: aim.x, z: aim.z };
    return {
      moveX: s.moveX, moveZ: s.moveZ, aimX: this.lastPointer.x, aimZ: this.lastPointer.z,
      fire: s.fire, dash: s.dash, kick: s.kick,
      weaponSlot: s.weaponSlot, weaponCycle: s.weaponCycle, swapWeapon: s.swapWeapon,
    };
  }

  /** The recorded FIGHT track of the current level (random, different from the previous level's). */
  private fightTrack: LicensedCue | null = null;
  private fightTrackWorld: object | null = null;

  private fightTrackOf(world: object | null): LicensedCue {
    if (world !== this.fightTrackWorld || !this.fightTrack) {
      this.fightTrackWorld = world;
      this.fightTrack = pickFightCue(Math.random(), this.fightTrack);
    }
    return this.fightTrack;
  }

  /** Picks the track from the run phase (and the floor theme inside a level). */
  private updateMusic(): void {
    const { session, audio } = this.deps;
    const alicorn = session.player.hasBuff('alicorn');
    switch (session.phase) {
      case 'menu':
        audio.setMusic({ track: 'menu', intensity: 0.3, alicorn: false });
        break;
      case 'story':
        audio.setMusic({ track: 'story', cue: homeCue(session.levelIndex, session.story?.id === 'epilogue'), intensity: 0.2, alicorn: false });
        break;
      case 'level': {
        const theme = session.world?.theme.id ?? 'lobby';
        const track: MusicTrack = theme === 'vault' ? 'boss' : theme === 'home' ? 'story' : theme;
        const cue = theme === 'vault' ? BOSS_CUE : theme === 'home' ? homeCue(session.levelIndex) : this.fightTrackOf(session.world);
        const world = session.world;
        // calm while the floor is being explored, hot with the combo, full blast in alicorn mode
        const combo = clamp(session.combo.count / 18, 0, 1);
        const boss = world?.boss ? 1 - world.boss.hp / world.boss.maxHp : 0;
        // a fight never drops below a driving base level: the player should stay in the flow
        const intensity = world?.phase === 'cleared' ? 0.2 : Math.max(0.32 + combo * 0.68, boss * 0.9);
        const danger = !!world && world.phase === 'fighting' && session.player.hp <= 1 && session.player.maxHp > 1;
        audio.setMusic({ track, cue, intensity, alicorn, danger });
        break;
      }
      case 'casino':
        audio.setMusic({ track: 'casino', intensity: 0.5, alicorn: false });
        break;
      case 'gameOver':
        audio.setMusic({ track: 'gameOver', intensity: 0, alicorn: false });
        break;
      case 'victory':
        audio.setMusic({ track: 'victory', cue: ENDING_CUE, intensity: 1, alicorn: false });
        break;
    }
  }
}
