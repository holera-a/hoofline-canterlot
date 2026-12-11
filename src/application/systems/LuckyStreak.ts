import { BUFFS, TRIPLE_EFFECTS } from '../../domain/content/buffs';
import { evaluateSpin, spinReels } from '../../domain/rules/slotmath';
import type { EventBus } from '../EventBus';
import type { GameWorld } from '../GameWorld';
import type { CombatService } from './CombatService';

/**
 * THE HOOK OF THE GAME: every kill pulls the lever of a live slot machine.
 *   no match -> nothing         pair -> short fire-rate buff
 *   three of a kind -> a category power-up (heal, bit storm, fury, rainboom ...)
 *   three crowns -> ALICORN MODE (invincible, x2.5 damage)
 */
export class LuckyStreak {
  constructor(
    private readonly world: GameWorld,
    private readonly bus: EventBus,
    private readonly combat: CombatService,
  ) {}

  /** Pull the lever (called once per kill). */
  pull(): void {
    const { world, bus } = this;
    const player = world.player;
    const reels = spinReels(world.rng);
    const result = evaluateSpin(reels, world.rng);
    world.liveReels = reels;
    world.liveReelsKind = result.kind;
    world.reelsSpunAt = world.time;
    bus.emit({ type: 'reelsSpun', reels, kind: result.kind });

    switch (result.kind) {
      case 'mixed':
        return;
      case 'pair': {
        const def = BUFFS.warm;
        player.grantBuff('warm', def.duration);
        this.announce('warm', def.name, def.text, def.color, 'warm');
        return;
      }
      case 'alicorn': {
        const def = BUFFS.alicorn;
        player.grantBuff('alicorn', def.duration);
        this.announce('buff', def.name, def.text, def.color, 'alicorn');
        return;
      }
      case 'jackpot': {
        const effect = TRIPLE_EFFECTS[result.categories[0]];
        if (effect.kind === 'heal') {
          player.heal(1);
          player.shield += 1;
          this.announce('heal', 'ZAP APPLE JAM!', '+1 apple and +1 shield', 0xff5a5a, null);
        } else if (effect.kind === 'bitStorm') {
          this.combat.dropBits(player.pos.x, player.pos.z, Math.round(30 * player.mods.bits));
          this.announce('bitStorm', 'BIT STORM!', 'Coins everywhere!', 0x7dff6b, null);
        } else {
          const def = BUFFS[effect.buff];
          player.grantBuff(def.id, def.duration);
          this.announce('buff', def.name, def.text, def.color, def.id);
        }
        return;
      }
    }
  }

  private announce(
    effect: 'warm' | 'heal' | 'bitStorm' | 'buff',
    name: string,
    text: string,
    color: number,
    buff: 'warm' | 'fury' | 'rainboom' | 'doubleTrouble' | 'alicorn' | null,
  ): void {
    this.bus.emit({ type: 'streakEffect', effect, name, text, color, buff });
  }
}
