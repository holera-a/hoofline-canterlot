/**
 * Temporary power-ups granted by the LIVE slot machine ("Lucky Streak").
 * Every kill pulls the lever; pairs and triples trigger these effects.
 */
import type { CategoryId } from '../rules/slotmath';

export type BuffId = 'warm' | 'fury' | 'rainboom' | 'doubleTrouble' | 'alicorn';

export interface BuffDef {
  readonly id: BuffId;
  readonly name: string;
  readonly text: string;
  readonly duration: number;
  readonly color: number;
}

export const BUFFS: Readonly<Record<BuffId, BuffDef>> = {
  warm: { id: 'warm', name: 'WARM STREAK', text: '+25% fire rate', duration: 3, color: 0xffd23f },
  fury: { id: 'fury', name: 'HORSESHOE FURY', text: 'x2 damage, pierce & ricochet', duration: 7, color: 0xffd23f },
  rainboom: { id: 'rainboom', name: 'RAINBOOM!', text: 'Rapid fire, fast hooves, free dashes', duration: 7, color: 0x19f3ff },
  doubleTrouble: { id: 'doubleTrouble', name: 'CUTIE MARK CRISIS', text: 'Every shot fires a 3-bullet fan', duration: 7, color: 0xff6ad5 },
  alicorn: { id: 'alicorn', name: 'ALICORN MODE', text: 'INVINCIBLE. x2.5 damage. Pure chaos.', duration: 8, color: 0xffffff },
};

/**
 * What a triple of each category does. Apple and Gem trigger instant effects
 * (heal+shield / bit storm) handled by the simulation; the others grant a buff.
 */
export type TripleEffect =
  | { kind: 'heal' }
  | { kind: 'bitStorm' }
  | { kind: 'buff'; buff: BuffId };

export const TRIPLE_EFFECTS: Readonly<Record<CategoryId, TripleEffect>> = {
  apple: { kind: 'heal' },
  shoe: { kind: 'buff', buff: 'fury' },
  rainbow: { kind: 'buff', buff: 'rainboom' },
  gem: { kind: 'bitStorm' },
  star: { kind: 'buff', buff: 'doubleTrouble' },
};
