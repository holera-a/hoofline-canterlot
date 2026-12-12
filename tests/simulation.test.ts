import { describe, expect, it } from 'vitest';
import { ENEMIES } from '../src/domain/content/enemies';
import { Enemy } from '../src/domain/entities/Enemy';
import { createHeadless } from './helpers';

describe('headless simulation (bot plays the game)', () => {
  it('level 1 (quick): enemies idle until noise/sight alerts them, then the bot clears the building', () => {
    const h = createHeadless();
    h.session.startRun('quick', 11);
    const w = h.session.world!;
    expect(w.enemies.length).toBeGreaterThan(3);
    expect(w.enemies.every((e) => e.alert !== 'alerted')).toBe(true); // everybody is asleep

    h.session.cheat('god'); // the enemies are deadly now; this test is about awareness and clearing
    h.run(300, () => h.session.world?.phase === 'cleared' || h.session.phase !== 'level');
    expect(h.count('enemyAlerted')).toBeGreaterThan(0);
    expect(h.count('enemyKilled')).toBeGreaterThan(3);
    // THE HOOK: every real kill pulls the lever (summons that vanish with the boss do not)
    const realKills = h.events.filter((e) => e.type === 'enemyKilled' && e.points > 0).length;
    expect(h.count('reelsSpun')).toBe(realKills);
    expect(h.count('bossAppeared')).toBe(1); // the floor boss came after the building was clear
    expect(h.count('levelCleared')).toBe(1);
    expect(h.session.world!.phase).toBe('cleared');
  });

  it('walking into the elevator after clearing leads to the casino', () => {
    const h = createHeadless();
    h.session.startRun('quick', 5);
    h.session.cheat('god'); // the flow is under test, not the bot's survival
    h.run(300, () => h.session.phase === 'casino');
    expect(h.session.phase).toBe('casino');
    expect(h.session.casino).not.toBeNull();
  });

  it('casino: free first spin, pick a card, the upgrade changes the player, next level starts', () => {
    const h = createHeadless();
    h.session.startRun('quick', 5);
    h.session.cheat('god'); // the flow is under test, not the bot's survival
    h.run(300, () => h.session.phase === 'casino');
    const casino = h.session.casino!;
    expect(casino.nextSpinCost).toBe(0);
    expect(casino.spin()).toBe(true);
    expect(casino.cards).toHaveLength(3);
    casino.finishSpin();
    const bitsBefore = h.session.player.bits;
    expect(casino.pick(0)).toBe(true);
    expect(casino.phase).toBe('done');
    expect(h.session.player.bits).toBeGreaterThanOrEqual(bitsBefore);
    h.session.leaveCasino();
    expect(h.session.phase).toBe('level');
    expect(h.session.levelIndex).toBe(2);
  });

  it('re-spinning costs bits and discards the old cards', () => {
    const h = createHeadless();
    h.session.startRun('quick', 5);
    h.session.cheat('god'); // the flow is under test, not the bot's survival
    h.run(300, () => h.session.phase === 'casino');
    const casino = h.session.casino!;
    casino.spin();
    casino.finishSpin();
    h.session.player.bits = 27;
    expect(casino.canSpin).toBe(false); // costs 28 on floor 1
    h.session.player.bits = 100;
    expect(casino.spin()).toBe(true);
    expect(h.session.player.bits).toBe(72);
    expect(casino.spinsDone).toBe(2);
  });

  it('held reels keep their symbol, cost extra and are limited to two', () => {
    const h = createHeadless();
    h.session.startRun('quick', 5);
    h.session.cheat('god'); // the flow is under test, not the bot's survival
    h.run(300, () => h.session.phase === 'casino');
    const casino = h.session.casino!;
    expect(casino.toggleHold(0)).toBe(false); // nothing to hold before the first spin
    casino.spin();
    casino.finishSpin();
    h.session.player.bits = 500;
    const first = [...casino.reels!];
    expect(casino.toggleHold(0)).toBe(true);
    expect(casino.toggleHold(2)).toBe(true);
    expect(casino.toggleHold(1)).toBe(false); // max two
    expect(casino.totalSpinCost).toBe(28 + 2 * 15);
    expect(casino.spin()).toBe(true);
    expect(h.session.player.bits).toBe(500 - 58);
    expect(casino.reels![0]).toBe(first[0]);
    expect(casino.reels![2]).toBe(first[2]);
    expect(casino.held).toEqual([false, false, false]); // holds reset after a spin
  });

  it('death offers a buy-in that respawns the player at the checkpoint', () => {
    const h = createHeadless();
    h.session.startRun('quick', 3);
    const w = h.session.world!;
    h.run(2.5); // intro
    w.player.hp = 1;
    w.player.invulnerable = 0;
    // a lethal hit through the public rules of the player
    expect(w.player.receiveHit()).toBe('dead');
    w.phase = 'dead';
    h.run(3, () => h.session.phase === 'gameOver');
    expect(h.session.phase).toBe('gameOver');
    expect(h.session.canBuyIn).toBe(false); // no bits yet
    h.session.player.bits = 500;
    expect(h.session.canBuyIn).toBe(true);
    expect(h.session.buyIn()).toBe(true);
    expect(h.session.phase).toBe('level');
    expect(h.session.world!.phase).toBe('fighting');
    expect(h.session.player.hp).toBe(h.session.player.maxHp);
    expect(h.session.player.bits).toBe(500 - 35);
  });

  it('the high score is saved when a run ends', () => {
    const h = createHeadless();
    h.session.startRun('quick', 3);
    h.run(4);
    h.session.combo.score = 12345;
    h.session.world!.phase = 'dead';
    h.session.player.hp = 0;
    h.run(3, () => h.session.phase === 'gameOver');
    expect(h.save.data.highScore).toBeGreaterThanOrEqual(12345);
    expect(h.count('runEnded')).toBe(1);
  });
});

describe('activity levels and the boss', () => {
  it('gallery: piñatas appear, popping them pulls the lever, rounds finish and the level completes', () => {
    const h = createHeadless();
    h.session.startRun('quick', 21, 3); // quick run, level 3
    // force the gallery variant regardless of the seed
    for (let seed = 1; seed < 40 && h.session.spec?.kind !== 'gallery'; seed++) h.session.startRun('quick', seed, 3);
    expect(h.session.spec!.kind).toBe('gallery');
    h.run(200, () => h.session.world?.phase === 'cleared');
    expect(h.session.world!.phase).toBe('cleared');
    expect(h.count('enemyKilled')).toBeGreaterThan(5);
    expect(h.count('roundStarted')).toBeGreaterThanOrEqual(1);
  });

  it('roulette: the ball lands, the other pads explode, the level completes after all spins', () => {
    const h = createHeadless();
    for (let seed = 1; seed < 60 && h.session.spec?.kind !== 'roulette'; seed++) h.session.startRun('quick', seed, 3);
    expect(h.session.spec!.kind).toBe('roulette');
    h.run(200, () => h.session.world?.phase === 'cleared');
    expect(h.count('rouletteSpin')).toBe(h.session.spec!.rounds);
    expect(h.count('explosion')).toBeGreaterThan(0);
    expect(h.session.world!.phase).toBe('cleared');
  });

  it('boss: Discord appears, attacks, and a victory ends the run', () => {
    const h = createHeadless();
    h.session.startRun('quick', 9, 5);
    h.session.cheat('god'); // the simple bot cannot dodge Discord; we only test the flow
    expect(h.session.spec!.kind).toBe('boss');
    expect(h.count('bossAppeared')).toBe(1);
    h.run(240, () => h.session.world?.phase === 'cleared');
    expect(h.session.world!.phase).toBe('cleared');
    h.run(60, () => h.session.phase === 'victory');
    expect(h.session.phase).toBe('victory');
    expect(h.save.data.victories).toBe(1);
  });

  it('boss: stage 3 opens with a chaos shift that moves the cover', () => {
    const h = createHeadless();
    h.session.startRun('quick', 9, 5);
    h.session.cheat('god');
    const w = h.session.world!;
    h.run(3);
    const before = w.level.coverVersion;
    w.boss!.hp = w.boss!.maxHp * 0.3; // straight into stage 3
    h.run(20, () => h.count('coverShifted') > 0);
    expect(h.count('coverShifted')).toBeGreaterThan(0);
    expect(w.level.coverVersion).toBeGreaterThan(before);
  });

  it('wings: clearing the first wing opens a VIP door and sets a checkpoint', () => {
    const h = createHeadless();
    h.session.startRun('quick', 4, 2);
    h.run(240, () => h.count('wingCleared') > 0);
    expect(h.count('wingCleared')).toBeGreaterThan(0);
    expect(h.count('doorOpened')).toBeGreaterThan(0);
    expect(h.count('checkpoint')).toBeGreaterThan(0);
  });
});

describe('full-length levels', () => {
  it('FULL levels are much longer than QUICK levels (a human needs ~3x the bot time: minutes, not seconds)', () => {
    const full = createHeadless();
    full.session.startRun('full', 8, 2);
    // this test measures how LONG a floor is, not whether the bot survives the (harder) enemies
    full.session.cheat('god');
    const fullEnemies = full.session.world!.enemies.length;
    const tFull = full.run(900, () => full.session.world?.phase === 'cleared' || full.session.phase !== 'level');
    expect(full.session.world!.phase).toBe('cleared');

    const quick = createHeadless();
    quick.session.startRun('quick', 8, 2);
    quick.session.cheat('god');
    const quickEnemies = quick.session.world!.enemies.length;
    const tQuick = quick.run(900, () => quick.session.world?.phase === 'cleared' || quick.session.phase !== 'level');

    expect(fullEnemies).toBeGreaterThanOrEqual(30);
    expect(quickEnemies).toBeLessThan(fullEnemies / 2);
    expect(tFull).toBeGreaterThan(55); // bot seconds; humans peek, retreat and replan -> 3-4 min
    expect(tFull).toBeGreaterThan(tQuick * 2);
  }, 120000);
});

describe('parasprite bomber', () => {
  function setup() {
    const h = createHeadless();
    h.session.startRun('quick', 5);
    const w = h.session.world!;
    w.godMode = false;
    w.phase = 'fighting';
    w.enemies.length = 0;
    w.pendingSpawns.length = 0;
    // park the player in the open and put a bomber just inside its trigger range
    const p = w.player;
    const bomber = new Enemy(w.newId(), ENEMIES.bomber, p.pos.x + 2.5, p.pos.z, 1);
    bomber.alert = 'alerted';
    w.enemies.push(bomber);
    return { h, w, bomber };
  }
  const idle = { moveX: 0, moveZ: 0, aimX: 0, aimZ: 0, fire: false, dash: false, kick: false, weaponSlot: null, weaponCycle: 0, swapWeapon: false };

  it('lights a fuse when it gets close and blows up the spot it stopped on', () => {
    const { h, w, bomber } = setup();
    for (let i = 0; i < 20; i++) h.session.update(1 / 60, idle);
    expect(bomber.phase).toBe('windup');
    expect(w.hazards.some((hz) => hz.owner === bomber.id)).toBe(true);
    const hp = w.player.hp;
    for (let i = 0; i < 120; i++) h.session.update(1 / 60, idle);
    expect(bomber.alive).toBe(false);
    expect(w.hazards.length).toBe(0);
    expect(w.player.hp).toBeLessThanOrEqual(hp); // standing in the blast hurts
  });

  it('killing it before the fuse burns down defuses it', () => {
    const { h, w, bomber } = setup();
    for (let i = 0; i < 20; i++) h.session.update(1 / 60, idle);
    expect(w.hazards.length).toBe(1);
    w.player.hp = 3;
    // direct kill through the combat rules, as a bolt would
    (h.session.sim as unknown as { combat: { damageEnemy: (e: Enemy, a: number, o: { dirX: number; dirZ: number }) => boolean } }).combat.damageEnemy(bomber, 5, { dirX: 1, dirZ: 0 });
    expect(w.hazards.length).toBe(0);
    for (let i = 0; i < 120; i++) h.session.update(1 / 60, idle);
    expect(w.player.hp).toBe(3);
  });
});

describe('ursa minor', () => {
  it('rears up when close, slams the ground, then is winded; dying mid-windup cancels the slam', () => {
    const idle = { moveX: 0, moveZ: 0, aimX: 0, aimZ: 0, fire: false, dash: false, kick: false, weaponSlot: null, weaponCycle: 0, swapWeapon: false };
    const h = createHeadless();
    h.session.startRun('quick', 5);
    const w = h.session.world!;
    w.phase = 'fighting';
    w.enemies.length = 0;
    w.pendingSpawns.length = 0;
    const p = w.player;
    const bear = new Enemy(w.newId(), ENEMIES.ursa, p.pos.x + 3, p.pos.z, 1);
    bear.alert = 'alerted';
    w.enemies.push(bear);
    for (let i = 0; i < 10; i++) h.session.update(1 / 60, idle);
    expect(bear.phase).toBe('windup');
    expect(w.hazards.some((hz) => hz.owner === bear.id)).toBe(true);
    for (let i = 0; i < 70; i++) h.session.update(1 / 60, idle);
    expect(bear.phase).toBe('rest');
    expect(w.hazards.length).toBe(0);
    for (let i = 0; i < 100; i++) h.session.update(1 / 60, idle);
    expect(bear.phase).not.toBe('rest');
    expect(bear.def.hp).toBeGreaterThanOrEqual(10); // a real tank
  });
});

describe('corrupted royal guard', () => {
  it('stops most ranged damage from the front, but not from behind, kicks or blasts', () => {
    const h = createHeadless();
    h.session.startRun('quick', 5);
    const w = h.session.world!;
    const combat = (h.session.sim as unknown as { combat: { damageEnemy: (e: Enemy, a: number, o: { dirX: number; dirZ: number; ranged?: boolean }) => boolean } }).combat;
    const make = (): Enemy => {
      const g = new Enemy(w.newId(), ENEMIES.guard, 0, 0, 1);
      g.facing.x = -1; // looking towards -x, so a shot flying +x hits the shield
      g.facing.z = 0;
      w.enemies.push(g);
      return g;
    };
    const front = make();
    combat.damageEnemy(front, 1, { dirX: 1, dirZ: 0, ranged: true });
    const hp = ENEMIES.guard.hp;
    expect(front.hp).toBeCloseTo(hp - 0.15, 5);
    const back = make();
    combat.damageEnemy(back, 1, { dirX: -1, dirZ: 0, ranged: true });
    expect(back.hp).toBe(hp - 1);
    const kicked = make();
    combat.damageEnemy(kicked, 1, { dirX: 1, dirZ: 0 }); // kicks / blasts are not "ranged"
    expect(kicked.hp).toBe(hp - 1);
  });
});
