import { describe, expect, it } from 'vitest';
import { ENEMIES, type EnemyId } from '../src/domain/content/enemies';
import { specForLevel } from '../src/domain/content/levels';
import { epilogue, storyBefore } from '../src/domain/content/story';
import { Enemy } from '../src/domain/entities/Enemy';
import { createRng } from '../src/domain/math/rng';
import { generateLevel } from '../src/domain/world/LevelGenerator';
import { createHeadless } from './helpers';

const idle = { moveX: 0, moveZ: 0, aimX: 0, aimZ: 0, fire: false, dash: false, kick: false, weaponSlot: null, weaponCycle: 0, swapWeapon: false };

/** A quiet arena: no enemies, player in the open; the caller adds what it wants to test. */
function arena() {
  const h = createHeadless();
  h.session.startRun('quick', 5);
  const w = h.session.world!;
  w.phase = 'fighting';
  w.godMode = true; // keep the player alive while behaviours are observed
  w.enemies.length = 0;
  w.pendingSpawns.length = 0;
  // no floor boss and no VIP doors re-opening (which would rebuild the walls) during the observation
  (w.spec as { boss: unknown }).boss = null;
  for (const wing of w.level.wings) w.clearedWings.add(wing.id);
  w.level.colliders = []; // open field: line of sight and movement are unobstructed
  const add = (id: EnemyId, dx: number, dz: number, hpScale = 1): Enemy => {
    const e = new Enemy(w.newId(), ENEMIES[id], w.player.pos.x + dx, w.player.pos.z + dz, hpScale);
    e.alert = 'alerted';
    w.enemies.push(e);
    return e;
  };
  const step = (seconds: number, intent = idle): void => {
    for (let i = 0; i < seconds * 60; i++) h.session.update(1 / 60, intent);
  };
  return { h, w, add, step };
}

describe('new enemies', () => {
  it('sniper: shows a laser, locks the aim, then fires one very fast bolt', () => {
    const { h, w, add, step } = arena();
    const s = add('sniper', 11, 0);
    s.timer = 0;
    step(0.1);
    expect(s.phase).toBe('aim');
    // while aiming the shot has not left yet
    step(0.5);
    expect(h.count('enemyShot')).toBe(0);
    let speed = 0;
    for (let i = 0; i < 120 && speed === 0; i++) {
      step(1 / 60);
      const bolt = w.projectiles.find((p) => p.owner === 'enemy');
      if (bolt) speed = Math.hypot(bolt.vel.x, bolt.vel.z);
    }
    expect(speed).toBeGreaterThan(38);
    expect(h.count('enemyShot')).toBe(1);
    expect(s.phase).toBe('move');
  });

  it('windigo: vanishes in frost and reappears close to the player', () => {
    const { h, w, add, step } = arena();
    const wd = add('windigo', 14, 0);
    wd.timer = 0;
    step(0.2);
    expect(wd.phase).toBe('windup');
    step(0.6);
    expect(h.count('blinked')).toBe(1);
    const d = Math.hypot(wd.pos.x - w.player.pos.x, wd.pos.z - w.player.pos.z);
    expect(d).toBeLessThan(8);
  });

  it('medic: patches up the most wounded ally in sight', () => {
    const { h, add, step } = arena();
    const drone = add('drone', 8, 3, 3); // 3 hp
    drone.hp = 1;
    const medic = add('medic', 10, 3);
    medic.timer = 0;
    step(0.5);
    expect(h.count('enemyHealed')).toBeGreaterThan(0);
    expect(drone.hp).toBeGreaterThan(1);
    expect(medic.hp).toBe(medic.maxHp);
  });
});

describe('doors', () => {
  it('kicking a doorway slams its door and crushes enemies on the far side', () => {
    const { h, w, add, step } = arena();
    const door = w.level.doors.find((d) => d.open)!;
    const cx = (door.box.minX + door.box.maxX) / 2;
    const cz = (door.box.minZ + door.box.maxZ) / 2;
    // stand 2 units in front of the door and put a drone right behind it
    const nx = door.wallAlongZ ? 1 : 0;
    const nz = door.wallAlongZ ? 0 : 1;
    w.player.pos.x = cx - nx * 2;
    w.player.pos.z = cz - nz * 2;
    const drone = new Enemy(w.newId(), ENEMIES.drone, cx + nx * 1.6, cz + nz * 1.6, 1);
    drone.alert = 'alerted';
    w.enemies.push(drone);
    void add;
    step(0.02, { ...idle, aimX: cx, aimZ: cz, kick: true });
    expect(h.count('doorSlam')).toBe(1);
    expect(drone.alive).toBe(false);
    expect(door.slam).toBeGreaterThan(0);
  });

  it('a stunned enemy neither moves nor acts', () => {
    const { w, add, step } = arena();
    const e = add('drone', 6, 0);
    e.stun = 1;
    const x = e.pos.x;
    step(0.5);
    expect(Math.abs(e.pos.x - x)).toBeLessThan(0.05);
    expect(w.player.hp).toBe(w.player.maxHp);
  });
});

describe('awareness', () => {
  it('most regular enemies start on a patrol route', () => {
    let patrols = 0;
    let total = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const level = generateLevel(specForLevel(2, 'full', 'gallery'), createRng(seed));
      for (const p of level.placements) {
        if (p.enemy !== 'drone' && p.enemy !== 'guard') continue;
        total++;
        if (p.patrol.length > 0) patrols++;
      }
    }
    expect(patrols / total).toBeGreaterThan(0.55);
  });

  it('an alerted enemy shouts: friends who can see it are alerted as well', () => {
    const { h, w, add } = arena();
    const a = add('drone', 5, 0);
    const b = add('drone', 7, 1);
    a.alert = 'idle';
    b.alert = 'idle';
    h.bus.emit({ type: 'shot', weapon: 'horn', x: a.pos.x, z: a.pos.z, angle: 0 });
    for (let i = 0; i < 3; i++) h.session.update(1 / 60, idle);
    expect(a.alert).toBe('alerted');
    expect(b.alert).toBe('alerted');
    void w;
  });
});

describe('casino: unlimited prizes', () => {
  it('can be bought again and again while you can pay, keeps every upgrade, and each one costs more', () => {
    const h = createHeadless();
    h.session.startRun('quick', 5);
    h.session.cheat('god');
    h.run(300, () => h.session.phase === 'casino');
    const c = h.session.casino!;
    expect(c.canBuyAnother).toBe(false); // nothing picked yet
    c.spin();
    c.finishSpin();
    c.pick(0);
    expect(c.phase).toBe('done');
    h.session.player.bits = 500;
    const first = c.prizes[0]!;
    expect(c.canBuyAnother).toBe(true);
    let lastPrice = 0;
    for (let i = 0; i < 3; i++) {
      const before = h.session.player.bits;
      const price = c.anotherCost;
      expect(price).toBeGreaterThan(lastPrice);
      lastPrice = price;
      expect(c.buyAnother()).toBe(true);
      expect(h.session.player.bits).toBe(before - price);
      expect(c.phase).toBe('spinning');
      c.finishSpin();
      c.pick(1);
      expect(c.phase).toBe('done');
    }
    expect(c.prizes).toHaveLength(4);
    expect(c.prizes[0]).toBe(first);
    h.session.player.bits = c.anotherCost - 1;
    expect(c.canBuyAnother).toBe(false); // the wallet is the only limit
  });
});

describe('story between floors', () => {
  it('every floor has a scene with a matching destination ticket; floor 1 hands over the blueprint', () => {
    for (const activity of ['gallery', 'roulette'] as const) {
      for (let i = 1; i <= 5; i++) {
        const scene = storyBefore(i, 'full', activity);
        expect(scene.lines.length).toBeGreaterThan(2);
        expect(scene.destination?.name).toBe(specForLevel(i, 'full', activity).name);
        expect(Boolean(scene.gift)).toBe(i === 1);
      }
    }
    expect(epilogue().destination).toBeNull();
  });

  it('the run goes story -> level -> casino -> story ... and the epilogue comes before the victory screen', () => {
    const h = createHeadless();
    h.session.storyEnabled = true;
    h.session.startRun('quick', 5);
    expect(h.session.phase).toBe('story');
    expect(h.session.story?.id).toBe('floor1');
    expect(h.session.player.hasBlueprint).toBe(true);
    h.session.finishStory();
    expect(h.session.phase).toBe('level');
    h.session.cheat('god');
    h.run(300, () => h.session.phase === 'casino');
    h.session.casino!.spin();
    h.session.casino!.finishSpin();
    h.session.casino!.pick(0);
    h.session.leaveCasino();
    expect(h.session.phase).toBe('story');
    expect(h.session.story?.id).toBe('floor2');
  });

  it('after the boss: epilogue first, then the victory screen', () => {
    const h = createHeadless();
    h.session.storyEnabled = true;
    h.session.startRun('quick', 9, 5);
    h.session.finishStory();
    h.session.cheat('god');
    h.run(300, () => h.session.world?.phase === 'cleared');
    h.run(60, () => h.session.phase !== 'level');
    expect(h.session.phase).toBe('story');
    expect(h.session.story?.id).toBe('epilogue');
    h.session.finishStory();
    expect(h.session.phase).toBe('victory');
  });
});

describe('floor bosses', () => {
  it('boss health grows with the player power (fresh pony = x1, capped at x3)', async () => {
    const { bossHealthScale } = await import('../src/domain/rules/bossScaling');
    const { Player } = await import('../src/domain/entities/Player');
    const fresh = new Player();
    expect(bossHealthScale(fresh)).toBeCloseTo(1, 5);
    const strong = new Player();
    strong.mods.damage = 2.2;
    strong.mods.fireRate = 1.6;
    strong.levelUpWeapon('horn', 3);
    expect(bossHealthScale(strong)).toBeGreaterThan(1.8);
    strong.mods.damage = 40;
    expect(bossHealthScale(strong)).toBe(3);
  });

  for (const id of ['pitBoss', 'bandit', 'chrysalis'] as const) {
    it(`${id}: announces and performs several different special attacks`, () => {
      const { h, w, add, step } = arena();
      const boss = add(id, 9, 0);
      w.boss = boss;
      boss.timer = 0.1;
      step(14);
      const attacks = new Set(h.events.filter((e) => e.type === 'bossAttack').map((e) => (e as { attack: string }).attack));
      expect(attacks.size).toBeGreaterThanOrEqual(2);
      const threats = h.count('enemyShot') + h.count('explosion') + h.count('enemySpawned') + h.count('blinked');
      expect(threats).toBeGreaterThan(5);
    });
  }

  it('the building floors have a boss; the elevator stays shut until it is dead', () => {
    expect(specForLevel(1, 'full', 'gallery').boss).toBe('pitBoss');
    expect(specForLevel(2, 'full', 'gallery').boss).toBe('bandit');
    expect(specForLevel(4, 'full', 'gallery').boss).toBe('chrysalis');
    const h = createHeadless();
    h.session.startRun('quick', 9);
    const w = h.session.world!;
    w.phase = 'fighting';
    for (const e of w.enemies) e.hp = 0;
    h.session.update(1 / 60, idle);
    h.session.update(1 / 60, idle);
    expect(w.boss?.def.id).toBe('pitBoss');
    expect(w.phase).toBe('fighting');
    w.boss!.hp = 0;
    h.session.update(1 / 60, idle);
    h.session.update(1 / 60, idle);
    expect(w.phase).toBe('cleared');
  });
});

describe('home between floors (Hotline Miami style)', () => {
  it('Lucky walks around at home, the doorbell rings, opening the door starts the dialogue', () => {
    const h = createHeadless();
    h.session.storyEnabled = true;
    h.session.startRun('quick', 4);
    expect(h.session.phase).toBe('story');
    expect(h.session.storyDialogue).toBe(false);
    const w = h.session.world!;
    expect(w.spec.kind).toBe('home');
    const parcel = w.enemies.find((e) => e.def.id === 'postmare')!;
    expect(parcel.variant).toBe(0); // floor 1: she is still fine
    // walk around: the player moves
    const x0 = w.player.pos.x;
    for (let i = 0; i < 30; i++) h.session.update(1 / 60, { ...idle, moveX: 1 });
    expect(w.player.pos.x).toBeGreaterThan(x0);
    for (let i = 0; i < 60 * 4; i++) h.session.update(1 / 60, idle);
    expect(h.count('doorbell')).toBeGreaterThan(0);
    expect(h.session.storyDialogue).toBe(false);
    const door = w.level.doors[0]!;
    w.player.pos.x = door.box.minX - 1.2;
    w.player.pos.z = (door.box.minZ + door.box.maxZ) / 2;
    h.session.update(1 / 60, idle);
    h.session.update(1 / 60, idle);
    expect(door.open).toBe(true);
    expect(h.session.storyDialogue).toBe(true);
    h.session.finishStory();
    expect(h.session.phase).toBe('level');
    expect(h.session.world!.spec.kind).toBe('clear');
  });

  it('the mail pony comes back more battered every floor, a skeleton by floor 5', () => {
    expect([1, 2, 3, 4, 5].map((i) => storyBefore(i, 'full', 'gallery').parcelWear)).toEqual([0, 1, 2, 3, 4]);
    expect(epilogue().parcelWear).toBe(4);
    expect(storyBefore(5, 'full', 'gallery').lines.some((l) => l.key === 'story.skeleton')).toBe(true);
  });
});

describe('healing apples', () => {
  it('medics drop apples often, floor bosses always, party guests never', async () => {
    const { appleChance } = await import('../src/domain/rules/loot');
    expect(appleChance('medic', 'medic', false)).toBeGreaterThan(0.2);
    expect(appleChance('pitBoss', 'miniboss', false)).toBe(1);
    expect(appleChance('pinata', 'pinata', true)).toBe(0);
    expect(appleChance('drone', 'drone', false)).toBe(0);
    expect(appleChance('drone', 'drone', true)).toBeGreaterThan(0);
  });

  it('an apple heals one apple of health, but stays on the floor while the player is healthy', async () => {
    const { Pickup } = await import('../src/domain/entities/Pickup');
    const { h, w, step } = arena();
    const eaten: number[] = [];
    h.bus.on('appleEaten', (e) => eaten.push(e.hp));
    const p = w.player;
    w.pickups.push(new Pickup(w.newId(), p.pos.x, p.pos.z, 0, 0, 1, 'apple'));
    step(0.6);
    expect(eaten).toHaveLength(0); // full health: not picked up
    p.hp = p.maxHp - 2;
    step(0.3);
    expect(eaten).toEqual([p.maxHp - 1]);
    expect(w.pickups.filter((c) => c.kind === 'apple' && !c.dead)).toHaveLength(0);
  });

  it('killing a medic can drop an apple', () => {
    const { w, add, step } = arena();
    let dropped = 0;
    for (let i = 0; i < 12; i++) {
      const m = add('medic', 4 + i, 3);
      m.hp = 0.1;
      const before = w.pickups.length;
      // shoot it point blank
      step(0.4, { ...idle, aimX: m.pos.x, aimZ: m.pos.z, fire: true });
      if (w.pickups.some((c, idx) => idx >= before && c.kind === 'apple')) dropped++;
    }
    expect(dropped).toBeGreaterThan(0);
  });
});

describe('apple pacing', () => {
  it('only one random apple at a time, and a cooldown between them; floor bosses ignore both', async () => {
    const { appleAllowed, APPLE_COOLDOWN } = await import('../src/domain/rules/loot');
    expect(appleAllowed(0, Infinity, false)).toBe(true);
    expect(appleAllowed(1, Infinity, false)).toBe(false);
    expect(appleAllowed(0, APPLE_COOLDOWN - 1, false)).toBe(false);
    expect(appleAllowed(3, 0, true)).toBe(true);
  });
});

describe('boss last words', () => {
  it('every floor boss has a scene, and it freezes the fight until it is read', async () => {
    const { bossTalk } = await import('../src/domain/content/bossTalk');
    for (const id of ['pitBoss', 'bandit', 'chrysalis']) {
      const lines = bossTalk(id)!;
      expect(lines.length).toBeGreaterThan(2);
      expect(lines.some((l) => l.who === 'lucky')).toBe(true);
    }
    expect(bossTalk('drone')).toBeNull();

    const { h, w, add, step } = arena();
    const boss = add('pitBoss', 6, 0);
    w.boss = boss;
    step(0.1);
    boss.hp = 0.01;
    step(0.5, { ...idle, aimX: boss.pos.x, aimZ: boss.pos.z, fire: true });
    expect(boss.alive).toBe(false);
    step(1.5);
    expect(h.session.bossTalk?.boss).toBe('pitBoss');
    const t = w.time;
    step(1);
    expect(w.time).toBe(t); // frozen
    h.session.finishBossTalk();
    step(0.2);
    expect(w.time).toBeGreaterThan(t);
    expect(h.count('bossTalk')).toBe(2);
  });

  it('is skipped when story scenes are turned off', () => {
    const { h, w, add, step } = arena();
    h.session.updateSettings({ story: false });
    const boss = add('bandit', 6, 0);
    w.boss = boss;
    step(0.1);
    boss.hp = 0.01;
    step(0.5, { ...idle, aimX: boss.pos.x, aimZ: boss.pos.z, fire: true });
    step(1.5);
    expect(h.session.bossTalk).toBeNull();
  });
});
