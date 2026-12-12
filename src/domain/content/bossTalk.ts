/**
 * What the floor bosses say when they go down. Short, ugly scenes after the fight: the boss is
 * dying, Lucky is standing over them, and every one of them knows something about her that she
 * does not want to hear. Together they hint that the "thief" Lucky is hunting is Lucky herself.
 * Plain data; the presentation layer shows it with pixel portraits.
 */
import type { Mood } from './story';

export type BossTalkId = 'pitBoss' | 'bandit' | 'chrysalis';
export type BossSpeaker = 'lucky' | 'boss';

export interface BossTalkLine {
  readonly who: BossSpeaker;
  readonly text: string;
  readonly key: string;
  readonly mood: Mood;
}

const RAW: Record<BossTalkId, ReadonlyArray<readonly [BossSpeaker, string, Mood?]>> = {
  pitBoss: [
    ['boss', "Twelve years on these tables. Never cheated a single pony. You can check the books.", 'sad'],
    ['lucky', "You took my sister's jar.", 'angry'],
    ['boss', "Kid... your sister never set hoof in here. You did. Every night for eleven nights.", 'sad'],
    ['boss', "You pawned that jar at my window yourself. I gave you a good rate.", 'neutral'],
    ['lucky', "Shut up.", 'angry'],
  ],
  bandit: [
    ['boss', "Clk. Clk. Coin... in. You... again.", 'neutral'],
    ['boss', "You fed me... every... bit. All night. You laughed... when I paid.", 'smirk'],
    ['lucky', "Machines don't remember anything.", 'angry'],
    ['boss', "I remember... every coin. They all... smelled like... her jar.", 'sad'],
    ['lucky', "...Who's even talking to a slot machine.", 'sad'],
  ],
  chrysalis: [
    ['boss', "I eat love, little thief. That's all I do. Do you know what I found in you?", 'smirk'],
    ['boss', "Nothing. You came in hollow. Something already ate you, long before me.", 'sad'],
    ['lucky', "Where's the jar.", 'angry'],
    ['boss', "Look at your hooves, Lucky. Who do you think you've been chasing?", 'neutral'],
    ['lucky', "It's not blood. It's cherry. From the machines.", 'surprised'],
  ],
};

/** The scene a floor boss plays when it dies (null for enemies without one). */
export function bossTalk(id: string): readonly BossTalkLine[] | null {
  const raw = RAW[id as BossTalkId];
  if (!raw) return null;
  return raw.map(([who, text, mood], i) => ({ who, text, key: `bossTalk.${id}.${i}`, mood: mood ?? 'neutral' }));
}

/** Every English line by dictionary key (collected into the English dictionary). */
export function bossTalkStrings(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const id of Object.keys(RAW)) for (const line of bossTalk(id)!) out[line.key] = line.text;
  return out;
}
