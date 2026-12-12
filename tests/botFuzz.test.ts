import { describe, expect, it } from 'vitest';
import { pointInBox } from '../src/domain/math/geometry';
import type { RunMode } from '../src/domain/content/levels';
import { createHeadless } from './helpers';

/** Checks the invariants that must hold after every simulation step; returns problems found. */
function checkInvariants(h: ReturnType<typeof createHeadless>, tag: string): string[] {
  const out: string[] = [];
  const s = h.session;
  const p = s.player;
  const bad = (m: string): number => out.push(`${tag}: ${m}`);
  if (!Number.isFinite(p.hp) || p.hp > p.maxHp) bad(`player hp ${p.hp}/${p.maxHp}`);
  if (!Number.isFinite(p.bits) || p.bits < 0 || !Number.isInteger(p.bits)) bad(`bits ${p.bits}`);
  if (!Number.isFinite(s.score) || s.score < 0) bad(`score ${s.score}`);
  const w = s.world;
  if (!w) return out;
  if (!Number.isFinite(p.pos.x) || !Number.isFinite(p.pos.z)) bad('player pos NaN');
  const ids = new Set<number>();
  const note = (id: number, what: string): void => { if (ids.has(id)) bad(`duplicate id ${id} (${what})`); ids.add(id); };
  for (const e of w.enemies) {
    note(e.id, 'enemy');
    if (!Number.isFinite(e.pos.x) || !Number.isFinite(e.pos.z) || !Number.isFinite(e.hp)) bad(`enemy ${e.def.id} NaN`);
    if (e.hp <= 0) bad(`dead enemy ${e.def.id} not reaped`);
    if (e.hp > e.maxHp + 1e-9) bad(`enemy ${e.def.id} hp ${e.hp} > max ${e.maxHp}`);
    if (w.level.colliders.some((b) => pointInBox(e.pos.x, e.pos.z, b))) bad(`enemy ${e.def.id} centre inside a collider at ${e.pos.x.toFixed(1)},${e.pos.z.toFixed(1)}`);
    if (Math.abs(e.pos.x) > w.level.width / 2 + 3 || Math.abs(e.pos.z) > w.level.height / 2 + 3) bad(`enemy ${e.def.id} left the map`);
  }
  for (const b of w.projectiles) {
    note(b.id, 'projectile');
    if (!Number.isFinite(b.pos.x) || !Number.isFinite(b.pos.z)) bad('projectile NaN');
    if (b.dead) bad('dead projectile not reaped');
  }
  for (const c of w.pickups) {
    note(c.id, 'pickup');
    if (!Number.isFinite(c.pos.x) || !Number.isFinite(c.pos.z) || !(c.value >= 0)) bad(`pickup ${c.kind} bad ${c.pos.x} ${c.value}`);
    if (c.dead) bad('dead pickup not reaped');
  }
  if (w.projectiles.length > 600) bad(`projectile leak ${w.projectiles.length}`);
  if (w.pickups.length > 400) bad(`pickup leak ${w.pickups.length}`);
  if (w.enemies.length > 150) bad(`enemy leak ${w.enemies.length}`);
  if (w.player.alive && w.level.colliders.some((b) => pointInBox(p.pos.x, p.pos.z, b))) bad('player centre inside a collider');
  return out;
}

function playRun(mode: RunMode, seed: number, startLevel: number, god: boolean, maxSeconds: number) {
  const h = createHeadless();
  h.session.startRun(mode, seed, startLevel);
  if (god) h.session.cheat('god');
  const problems: string[] = [];
  let frames = 0;
  let noteStuck = '';
  let deaths = 0;
  const dt = 1 / 60;
  let lastKills = 0;
  let lastProgress = 0;
  let t = 0;
  while (t < maxSeconds) {
    if (h.session.bossTalk) h.session.finishBossTalk(); // the bot skips a boss's last words
    const w = h.session.world;
    const intent = w ? h.bot.intent(w, dt) : undefined;
    if (!intent) break;
    h.session.update(dt, intent);
    t += dt;
    frames++;
    if (h.session.phase === 'casino' || h.session.phase === 'victory') break;
    if (frames % 6 === 0) problems.push(...checkInvariants(h, `${mode} s${seed} L${startLevel} t=${t.toFixed(0)}`));
    if (h.session.phase === 'gameOver') {
      // buy in when possible, otherwise the run is over
      h.session.player.bits += 100;
      if (!h.session.buyIn()) break;
      deaths++;
    }
    const kills = h.session.world?.kills ?? 0;
    if (kills !== lastKills) { lastKills = kills; lastProgress = t; }
    if (problems.length > 5) break;
  }
  if (t - lastProgress > 150 && h.session.phase === 'level') noteStuck = `no kill for ${(t - lastProgress).toFixed(0)}s (alive ${h.session.world?.enemiesAlive}, phase ${h.session.world?.phase})`;
  return { h, problems, t, deaths, stuck: noteStuck, finished: h.session.phase === 'casino' || h.session.phase === 'victory' };
}

const SEEDS = Number(process.env.FUZZ_SEEDS ?? 3);
const LEVELS = (process.env.FUZZ_LEVELS ?? '1,2,3,4,5').split(',').map(Number);
const GOD = process.env.FUZZ_GOD !== '0';

describe('bot fuzz: invariants hold and every floor can be finished', () => {
  for (const mode of ['quick', 'full'] as RunMode[]) {
    for (const level of LEVELS) {
      it(`${mode} floor ${level}`, () => {
        const failures: string[] = [];
        for (let seed = 1; seed <= SEEDS; seed++) {
          const r = playRun(mode, seed * 101, level, GOD, mode === 'quick' ? 400 : 900);
          failures.push(...r.problems.slice(0, 3));
          if (r.stuck) failures.push(`${mode} s${seed * 101} L${level}: ${r.stuck}`);
          if (!r.finished && !r.stuck && r.problems.length === 0 && r.deaths < 25 && r.h.session.phase !== 'gameOver') failures.push(`${mode} s${seed * 101} L${level}: not finished in time (phase ${r.h.session.phase}, ${r.h.session.world?.enemiesAlive} alive)`);
        }
        expect(failures).toEqual([]);
      }, 600_000);
    }
  }
});
