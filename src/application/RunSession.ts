import type { Lang } from '../domain/i18n/format';
import { bossTalk, type BossTalkLine } from '../domain/content/bossTalk';
import { epilogue, storyBefore, type StoryScene } from '../domain/content/story';
import type { Enemy } from '../domain/entities/Enemy';
import { homeSpec, type RunMode, type LevelSpec, pickActivity, specForLevel, RUN_LENGTH } from '../domain/content/levels';
import { Player } from '../domain/entities/Player';
import { createRng, type Rng } from '../domain/math/rng';
import { buyInCost } from '../domain/rules/buyIn';
import { ComboTracker, type Grade } from '../domain/rules/scoring';
import { WEAPON_ORDER } from '../domain/content/weapons';
import { generateLevel } from '../domain/world/LevelGenerator';
import { CasinoSession } from './CasinoSession';
import type { EventBus } from './EventBus';
import type { RunPhase } from './events';
import type { GameWorld } from './GameWorld';
import { LevelSimulation } from './LevelSimulation';
import { IDLE_INTENT, type PlayerIntent } from './PlayerIntent';
import { DEFAULT_SETTINGS, EMPTY_SAVE, type GameSettings, type SaveData, type SaveRepository } from './ports';

/** Time the elevator doors take to close before the casino (or the story) appears. */
export const ELEVATOR_CLOSE_TIME = 0.8;

export interface LevelResult {
  index: number;
  seconds: number;
  grade: Grade;
  bestCombo: number;
  damageTaken: number;
  kills: number;
}

/**
 * The state machine of a whole RUN:
 *   menu -> level -> casino -> level -> ... -> boss level -> victory
 *                \-> gameOver (buy in = back to the level, or start a new run)
 * It owns the player (who keeps upgrades between levels), the score and the saves.
 */
export class RunSession {
  phase: RunPhase = 'menu';
  mode: RunMode = 'full';
  levelIndex = 0;
  sim: LevelSimulation | null = null;
  casino: CasinoSession | null = null;
  /** The home scene currently shown (phase 'story'). */
  story: StoryScene | null = null;
  /** True once the front door is open at home: the dialogue is on screen. */
  storyDialogue = false;
  /** Last words of a floor boss: the fight is frozen while this is on screen. */
  bossTalk: { readonly boss: string; readonly lines: readonly BossTalkLine[] } | null = null;
  /** The floor boss being fought (to notice the moment it dies). */
  private bossSeen: Enemy | null = null;
  private bossTalkTimer = 0;
  /** Story scenes between floors can be switched off (tests, ?nostory). */
  storyEnabled = false;
  player = new Player();
  combo = new ComboTracker();
  buyIns = 0;
  paused = false;
  attract = false;
  endless = false;
  elapsed = 0;
  lastResult: LevelResult | null = null;
  newHighScore = false;
  save: SaveData;
  /** The debug panel was opened: cheats work without ?demo. */
  debugEnabled = false;
  /** Demo cheats stay active for the whole run. */
  demoGod = false;

  private seed = 1;
  private activity: 'gallery' | 'roulette' = 'gallery';
  private rng: Rng = createRng(1);
  private deathTimer = 0;
  /** Seconds since the player stepped into the elevator. */
  private exitTimer = 0;
  private attractTimer = 0;
  private finalized = false;

  constructor(
    private readonly bus: EventBus,
    private readonly repo: SaveRepository,
    readonly demoEnabled = false,
  ) {
    const loaded = repo.load();
    this.save = { ...EMPTY_SAVE, ...loaded, settings: { ...DEFAULT_SETTINGS, ...loaded.settings } };
    bus.on('levelCleared', (e) => {
      this.lastResult = {
        index: e.index, seconds: e.seconds, grade: e.grade, bestCombo: e.bestCombo,
        damageTaken: e.damageTaken, kills: e.kills,
      };
      if (!this.attract) {
        this.save.bestFloor = Math.max(this.save.bestFloor, e.index);
        this.repo.save(this.save);
      }
    });
  }

  // ------------------------------------------------------------- accessors
  get world(): GameWorld | null {
    return this.sim?.world ?? null;
  }

  get spec(): LevelSpec | null {
    return this.sim?.world.spec ?? null;
  }

  get score(): number {
    return this.combo.score;
  }

  get buyInPrice(): number {
    return buyInCost(this.buyIns);
  }

  get canBuyIn(): boolean {
    return this.phase === 'gameOver' && !this.attract && this.player.bits >= this.buyInPrice && this.sim !== null;
  }

  // ---------------------------------------------------------------- run flow
  /** Starts a fresh run. `startLevel > 1` is a demo helper. */
  startRun(mode: RunMode, seed: number = (Date.now() & 0xffffff) + 1, startLevel = 1): void {
    this.endSim();
    this.attract = false;
    this.endless = false;
    this.mode = mode;
    this.seed = seed;
    this.rng = createRng(seed ^ 0x9e3779b9);
    this.activity = pickActivity(this.rng);
    this.player = new Player();
    this.player.hasBlueprint = true; // a gift from the story: see the intro scene
    this.combo = new ComboTracker();
    this.buyIns = 0;
    this.elapsed = 0;
    this.lastResult = null;
    this.newHighScore = false;
    this.finalized = false;
    this.paused = false;
    this.deathTimer = 0;
    if (startLevel > 1 && this.demoEnabled) this.unlockAllWeapons();
    this.levelIndex = startLevel;
    this.enterStoryOrLevel();
  }

  /** The bot-driven background of the title screen. */
  startAttract(): void {
    this.endSim();
    this.attract = true;
    this.mode = 'quick';
    this.seed = 7;
    this.rng = createRng(7);
    this.activity = 'gallery';
    this.player = new Player();
    this.player.hasBlueprint = true;
    this.unlockAllWeapons();
    this.combo = new ComboTracker();
    this.levelIndex = 1;
    this.phase = 'menu';
    this.beginLevel(true);
    this.phase = 'menu';
  }

  update(dt: number, intent: PlayerIntent): void {
    if (this.paused || this.bossTalk) return;

    if (this.phase === 'story' && this.sim) {
      // walking around at home: the dialogue starts once the front door is open
      // during the dialogue Lucky stands still and looks at whoever is at the door
      const visitor = this.sim.world.enemies.find((e) => e.def.id === 'postmare');
      const listen = visitor ? { ...IDLE_INTENT, aimX: visitor.pos.x, aimZ: visitor.pos.z } : IDLE_INTENT;
      this.sim.update(dt, this.storyDialogue ? listen : intent);
      if (this.sim.world.storyTrigger && !this.storyDialogue) this.storyDialogue = true;
      return;
    }

    if (this.phase === 'level' || (this.phase === 'menu' && this.attract)) {
      if (!this.sim) return;
      if (this.phase === 'level') this.elapsed += dt;
      this.sim.update(dt, intent);
      const w = this.sim.world;
      if (!this.attract) this.watchBoss(w, dt);

      if (this.attract) {
        if (w.phase === 'cleared') {
          this.attractTimer += dt;
          if (this.attractTimer > 2.5) {
            this.levelIndex = (this.levelIndex % 3) + 1; // cycle: lobby, slot hall, party
            if (this.levelIndex === 3) this.activity = 'gallery';
            this.beginLevel(true);
            this.phase = 'menu';
          }
        }
        return;
      }

      if (w.phase === 'dead') {
        this.deathTimer += dt;
        if (this.deathTimer > 1.4) this.enterGameOver();
      } else if (w.phase === 'exited') {
        // the elevator doors close first (the presentation animates them), then the ride begins
        if (this.exitTimer === 0) this.bus.emit({ type: 'elevatorEntered' });
        this.exitTimer += dt;
        if (this.exitTimer >= ELEVATOR_CLOSE_TIME) this.onLevelExited();
      }
    }
  }

  /** Pay bits to continue from the last checkpoint. */
  buyIn(): boolean {
    if (!this.canBuyIn || !this.sim) return false;
    this.player.bits -= this.buyInPrice;
    this.buyIns += 1;
    this.deathTimer = 0;
    this.finalized = false; // the run goes on; score is recorded again on the next death
    this.setPhase('level');
    this.sim.respawn();
    return true;
  }

  /** After the victory screen: keep playing with harder levels. */
  continueEndless(): void {
    if (this.phase !== 'victory') return;
    this.endless = true;
    this.finalized = false;
    this.enterCasino();
  }

  leaveCasino(): void {
    if (this.phase !== 'casino') return;
    this.casino = null;
    this.levelIndex += 1;
    this.enterStoryOrLevel();
  }

  /**
   * A floor boss that has just died gets a moment (the slow-mo kill and the gore), then the game
   * freezes and it says its last words (if story scenes are on and the player survived).
   */
  private watchBoss(w: GameWorld, dt: number): void {
    if (w.boss && w.boss.def.ai.kind === 'miniboss') this.bossSeen = w.boss;
    const boss = this.bossSeen;
    if (!boss || boss.alive) return;
    this.bossTalkTimer += dt;
    if (this.bossTalkTimer < 1.3 || w.phase === 'dead') return;
    this.bossSeen = null;
    this.bossTalkTimer = 0;
    const lines = bossTalk(boss.def.id);
    if (!lines || !this.save.settings.story || !w.player.alive) return;
    this.bossTalk = { boss: boss.def.id, lines };
    this.bus.emit({ type: 'bossTalk', boss: boss.def.id, on: true });
  }

  /** The boss scene is over (read or skipped): back to the fight. */
  finishBossTalk(): void {
    if (!this.bossTalk) return;
    const boss = this.bossTalk.boss;
    this.bossTalk = null;
    this.bus.emit({ type: 'bossTalk', boss, on: false });
  }

  /** The player has read the scene: go on to the floor (or, after the epilogue, to the victory screen). */
  finishStory(): void {
    if (this.phase !== 'story') return;
    const wasEpilogue = this.story?.id === 'epilogue';
    this.story = null;
    this.storyDialogue = false;
    this.endSim();
    if (wasEpilogue) this.setPhase('victory');
    else this.beginLevel();
  }

  togglePause(): void {
    if (this.phase === 'level' && !this.attract && !this.bossTalk) this.paused = !this.paused;
  }

  backToMenu(): void {
    this.endSim();
    this.startAttract();
  }

  /** Demo-mode cheats (only when the page was opened with ?demo). */
  cheat(name: string): void {
    if (!this.demoEnabled && !this.debugEnabled) return;
    switch (name) {
      case 'god':
        this.demoGod = !this.demoGod;
        if (this.sim) this.sim.world.godMode = this.demoGod;
        break;
      case 'weapons':
        this.unlockAllWeapons();
        break;
      case 'levelup':
        for (const id of this.player.ownedWeapons()) this.player.levelUpWeapon(id, 1);
        break;
      case 'skip':
        if (this.phase === 'level') this.sim?.forceClear();
        break;
      case 'bits':
        this.player.bits += 300;
        break;
      case 'heal':
        this.player.hp = this.player.maxHp;
        break;
      case 'elevator':
        // straight to the casino: clear the floor and step into the elevator
        if (this.phase === 'level' && this.sim) {
          this.sim.forceClear();
          const w = this.sim.world;
          w.player.pos.x = w.portal.x;
          w.player.pos.z = w.portal.z;
        }
        break;
    }
  }

  /** Debug panel: starts a fresh run directly at floor `floor` (1-5), skipping the story. */
  debugStartAt(floor: number): void {
    if (!this.debugEnabled && !this.demoEnabled) return;
    this.startRun(this.attract ? 'full' : this.mode);
    this.endSim();
    this.story = null;
    this.storyDialogue = false;
    this.levelIndex = floor;
    this.beginLevel();
  }

  /** Stores changed settings (the adapters are updated by whoever listens in main.ts). */
  updateSettings(patch: Partial<GameSettings>): GameSettings {
    this.save.settings = { ...this.save.settings, ...patch };
    this.repo.save(this.save);
    this.bus.emit({ type: 'settingsChanged' });
    return this.save.settings;
  }

  /** Remembers the chosen language between visits. */
  rememberLanguage(lang: Lang): void {
    this.save.lang = lang;
    this.repo.save(this.save);
  }

  /** Remembers the sound preference between visits. */
  rememberMuted(muted: boolean): void {
    this.save.muted = muted;
    this.repo.save(this.save);
  }

  // -------------------------------------------------------------- internals
  private unlockAllWeapons(): void {
    for (const id of WEAPON_ORDER) this.player.unlockWeapon(id);
  }

  private beginLevel(quiet = false): void {
    this.endSim();
    const spec = specForLevel(this.levelIndex, this.mode, this.activity);
    const level = generateLevel(spec, createRng(this.seed + this.levelIndex * 7919));
    if (this.levelIndex > 1 && !this.attract) this.player.heal(1);
    this.attractTimer = 0;
    this.deathTimer = 0;
    this.exitTimer = 0;
    this.sim = new LevelSimulation(spec, level, this.player, this.combo, createRng(this.seed * 31 + this.levelIndex), this.bus, {
      godMode: this.attract || this.demoGod,
    });
    if (!quiet) this.setPhase('level');
    else this.phase = 'level';
  }

  private enterStoryOrLevel(): void {
    if (!this.storyEnabled || this.attract) {
      this.beginLevel();
      return;
    }
    this.story = storyBefore(this.levelIndex, this.mode, this.activity);
    this.startHome(this.levelIndex);
  }

  /**
   * Hotline-Miami style interlude: Lucky is at home and can walk around (no shooting). The doorbell
   * rings; when she opens the front door the dialogue starts (`storyDialogue`, shown by StoryView).
   */
  private startHome(index: number): void {
    this.endSim();
    this.storyDialogue = false;
    const spec = homeSpec(index);
    const level = generateLevel(spec, createRng(this.seed + index));
    this.sim = new LevelSimulation(spec, level, this.player, this.combo, createRng(this.seed * 13 + index), this.bus);
    this.sim.world.phase = 'fighting'; // no level intro card at home
    this.setPhase('story');
  }

  private onLevelExited(): void {
    const spec = this.spec;
    if (spec && spec.kind === 'boss' && !this.endless && this.levelIndex % RUN_LENGTH === 0) {
      this.finish(true);
      this.endSim();
      if (this.storyEnabled) {
        this.story = epilogue();
        this.startHome(this.levelIndex + 1);
      } else {
        this.setPhase('victory');
      }
      return;
    }
    this.enterCasino();
  }

  private enterCasino(): void {
    this.endSim();
    this.casino = new CasinoSession(this.player, createRng(this.seed * 17 + this.levelIndex), this.bus, this.levelIndex === 1, this.levelIndex);
    this.setPhase('casino');
  }

  private enterGameOver(): void {
    this.finish(false);
    this.setPhase('gameOver');
  }

  /** Records the score once per run and announces the end. */
  private finish(victory: boolean): void {
    if (this.finalized) return;
    this.finalized = true;
    this.newHighScore = this.combo.score > this.save.highScore;
    if (this.newHighScore) this.save.highScore = this.combo.score;
    if (victory) this.save.victories += 1;
    this.save.bestFloor = Math.max(this.save.bestFloor, this.levelIndex);
    this.repo.save(this.save);
    this.bus.emit({
      type: 'runEnded', victory, score: this.combo.score, level: this.levelIndex, newHighScore: this.newHighScore,
    });
  }

  private setPhase(phase: RunPhase): void {
    this.phase = phase;
    this.bus.emit({ type: 'phaseChanged', phase });
  }

  private endSim(): void {
    this.bossSeen = null;
    this.bossTalk = null;
    this.bossTalkTimer = 0;
    this.sim?.dispose();
    this.sim = null;
  }
}
