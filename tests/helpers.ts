import { EventBus } from '../src/application/EventBus';
import type { GameEvent } from '../src/application/events';
import { Autopilot } from '../src/application/Autopilot';
import { EMPTY_SAVE, type SaveData, type SaveRepository } from '../src/application/ports';
import { RunSession } from '../src/application/RunSession';
import { createRng } from '../src/domain/math/rng';

export class MemorySave implements SaveRepository {
  data: SaveData = { ...EMPTY_SAVE };
  load(): SaveData {
    return { ...this.data };
  }
  save(d: SaveData): void {
    this.data = { ...d };
  }
}

export function createHeadless(demo = true) {
  const bus = new EventBus();
  const events: GameEvent[] = [];
  bus.onAny((e) => events.push(e));
  const save = new MemorySave();
  const session = new RunSession(bus, save, demo);
  const bot = new Autopilot(createRng(1234));
  const count = (type: GameEvent['type']): number => events.filter((e) => e.type === type).length;

  /** Advances the game with the bot at 60 fps for up to `seconds` (stops early when `until` is true). */
  function run(seconds: number, until: () => boolean = () => false): number {
    const dt = 1 / 60;
    let t = 0;
    while (t < seconds && !until()) {
      // the bot does not read: a boss's last words are skipped at once
      if (session.bossTalk) session.finishBossTalk();
      const w = session.world;
      session.update(dt, w ? bot.intent(w, dt) : { moveX: 0, moveZ: 0, aimX: 0, aimZ: 0, fire: false, dash: false, kick: false, weaponSlot: null, weaponCycle: 0, swapWeapon: false });
      t += dt;
    }
    return t;
  }
  return { bus, events, save, session, bot, count, run };
}
