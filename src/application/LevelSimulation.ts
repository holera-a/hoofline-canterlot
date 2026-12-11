import { THEMES } from '../domain/content/floors';
import type { LevelSpec } from '../domain/content/levels';
import type { Player } from '../domain/entities/Player';
import { dist } from '../domain/math/geometry';
import type { Rng } from '../domain/math/rng';
import { type ComboTracker, gradeFloor } from '../domain/rules/scoring';
import type { Level } from '../domain/world/Level';
import type { EventBus } from './EventBus';
import { GameWorld } from './GameWorld';
import { BossMode } from './modes/BossMode';
import { ClearMode } from './modes/ClearMode';
import { GalleryMode } from './modes/GalleryMode';
import type { LevelMode } from './modes/LevelMode';
import { RouletteMode } from './modes/RouletteMode';
import { HomeMode } from './modes/HomeMode';
import type { PlayerIntent } from './PlayerIntent';
import { AlertSystem } from './systems/AlertSystem';
import { CombatService } from './systems/CombatService';
import { EnemySystem } from './systems/EnemySystem';
import { HazardSystem } from './systems/HazardSystem';
import { LuckyStreak } from './systems/LuckyStreak';
import { PickupSystem } from './systems/PickupSystem';
import { PlayerSystem } from './systems/PlayerSystem';
import { ProjectileSystem } from './systems/ProjectileSystem';

/**
 * Runs ONE level: owns the world and the systems, advances them in a fixed
 * order every frame, and decides when the level is cleared / the player died.
 */
export class LevelSimulation {
  readonly world: GameWorld;
  private readonly combat: CombatService;
  private readonly playerSystem: PlayerSystem;
  private readonly alertSystem: AlertSystem;
  private readonly enemySystem: EnemySystem;
  private readonly hazardSystem: HazardSystem;
  private readonly projectileSystem: ProjectileSystem;
  private readonly pickupSystem: PickupSystem;
  private readonly mode: LevelMode;

  constructor(
    spec: LevelSpec,
    level: Level,
    player: Player,
    combo: ComboTracker,
    rng: Rng,
    private readonly bus: EventBus,
    options: { godMode?: boolean } = {},
  ) {
    this.world = new GameWorld(spec, THEMES[spec.theme], level, player, combo, rng);
    this.world.godMode = options.godMode ?? false;
    const world = this.world;

    player.startLevel();
    player.pos.x = level.spawn.x;
    player.pos.z = level.spawn.z;
    player.aim = -Math.PI / 2;
    combo.reset();

    this.combat = new CombatService(world, bus);
    this.playerSystem = new PlayerSystem(world, bus, this.combat);
    this.alertSystem = new AlertSystem(world, bus);
    this.enemySystem = new EnemySystem(world, bus, this.combat);
    this.hazardSystem = new HazardSystem(world, bus, this.combat);
    this.projectileSystem = new ProjectileSystem(world, bus, this.combat);
    this.pickupSystem = new PickupSystem(world, bus);
    const streak = new LuckyStreak(world, bus, this.combat);
    this.combat.onEnemyKilled = () => streak.pull();

    const services = { world, bus, combat: this.combat, enemies: this.enemySystem };
    this.mode = createMode(spec, services);
    this.mode.setup();

    bus.emit({
      type: 'levelStarted', index: spec.index, name: spec.name, tagline: spec.tagline, kind: spec.kind, theme: spec.theme,
    });
  }

  update(dt: number, intent: PlayerIntent): void {
    const { world, bus } = this;
    if (world.phase === 'exited') return;

    if (world.phase === 'intro') {
      world.introTimer -= dt;
      if (world.introTimer <= 0) world.phase = 'fighting';
      return;
    }

    world.time += dt;
    this.playerSystem.update(dt, intent);
    this.alertSystem.update();
    this.enemySystem.update(dt);
    if (world.phase !== 'dead') this.mode.update(dt);
    this.hazardSystem.update(dt);
    this.projectileSystem.update(dt);
    this.pickupSystem.update(dt);
    if (world.combo.update(dt)) bus.emit({ type: 'comboBroken' });
    this.reap();

    if (world.phase === 'fighting' && this.mode.complete) this.finishLevel();
    if (world.phase === 'cleared' && world.player.alive) {
      const p = world.player;
      if (dist(p.pos.x, p.pos.z, world.portal.x, world.portal.z) < 2) world.phase = 'exited';
    }
  }

  /** Buy-in: bring the player back to the last checkpoint with full health. */
  respawn(): void {
    const { world, bus } = this;
    const p = world.player;
    p.hp = p.maxHp;
    p.shield = p.mods.shieldMax;
    p.pos.x = world.checkpoint.x;
    p.pos.z = world.checkpoint.z;
    p.vel.x = p.vel.z = 0;
    p.invulnerable = 2.5;
    world.phase = 'fighting';
    for (const b of world.projectiles) if (b.owner === 'enemy') b.dead = true;
    world.hazards.length = 0;
    bus.emit({ type: 'playerRespawned', x: p.pos.x, z: p.pos.z });
  }

  /** Debug / demo helper: instantly wins the level. */
  forceClear(): void {
    const { world } = this;
    for (const e of world.enemies) e.hp = 0;
    world.pendingSpawns.length = 0;
    world.hazards.length = 0;
    world.boss = null;
    this.reap();
    if (world.phase === 'fighting' || world.phase === 'intro') this.finishLevel();
  }

  dispose(): void {
    this.alertSystem.dispose();
    this.mode.dispose();
  }

  private finishLevel(): void {
    const { world, bus } = this;
    world.phase = 'cleared';
    world.portalOpen = true;
    for (const b of world.projectiles) if (b.owner === 'enemy') b.dead = true;
    const grade = gradeFloor(world.time, world.combo.bestCount, world.damageTaken);
    bus.emit({
      type: 'levelCleared', index: world.spec.index, seconds: world.time, grade,
      bestCombo: world.combo.bestCount, damageTaken: world.damageTaken, kills: world.kills,
    });
  }

  private reap(): void {
    const { world } = this;
    removeIf(world.enemies, (e) => !e.alive);
    removeIf(world.projectiles, (b) => b.dead);
    removeIf(world.pickups, (c) => c.dead);
    if (world.boss && !world.boss.alive) world.boss = null;
  }
}

function removeIf<T>(list: T[], predicate: (item: T) => boolean): void {
  let write = 0;
  for (let read = 0; read < list.length; read++) {
    const item = list[read]!;
    if (!predicate(item)) list[write++] = item;
  }
  list.length = write;
}

function createMode(spec: LevelSpec, services: ConstructorParameters<typeof ClearMode>[0]): LevelMode {
  switch (spec.kind) {
    case 'clear':
      return new ClearMode(services);
    case 'gallery':
      return new GalleryMode(services);
    case 'roulette':
      return new RouletteMode(services);
    case 'boss':
      return new BossMode(services);
    case 'home':
      return new HomeMode(services);
  }
}

