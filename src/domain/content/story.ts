/**
 * The story told between floors, as plain data. Before every floor Lucky Streak is at home in
 * her cottage and the mail pony Postmare Parcel arrives with news from Mr. Quill, the retired
 * architect of Canterlot Casino, saying where she goes next. The presentation layer only renders it.
 */
import { RUN_LENGTH, specForLevel, type RunMode } from './levels';

export type Speaker = 'narrator' | 'lucky' | 'parcel';
export type TimeOfDay = 'dawn' | 'day' | 'dusk' | 'night';
/** Facial expression of the speaker for one line (the art switches brows and mouth). */
export type Mood = 'neutral' | 'happy' | 'angry' | 'surprised' | 'sad' | 'smirk';

export interface StoryLine {
  readonly who: Speaker;
  /** English text; the UI shows the translation stored under `key`. */
  readonly text: string;
  readonly key?: string;
  readonly mood?: Mood;
}

/** An item handed over in a scene (shown as a card). */
export interface StoryGift {
  readonly name: string;
  readonly text: string;
}

export interface StoryScene {
  readonly id: string;
  readonly time: TimeOfDay;
  /** Small caption in the corner, e.g. "Ponyville, 6:12 a.m." */
  readonly place: string;
  readonly placeKey?: string;
  readonly lines: readonly StoryLine[];
  readonly gift?: StoryGift;
  /**
   * How battered Postmare Parcel is (0 = fine ... 4 = a skeleton). Every floor she comes back
   * worse; by the end Lucky is chatting with bones and does not notice.
   */
  readonly parcelWear: number;
  /** The ticket shown at the end: where Lucky goes next (null in the epilogue). */
  readonly destination: { readonly floor: string; readonly name: string; readonly tagline: string; readonly index: number; readonly theme: string } | null;
}

const N = (text: string): StoryLine => ({ who: 'narrator', text });
const L = (text: string, mood: Mood = 'neutral'): StoryLine => ({ who: 'lucky', text, mood });
const P = (text: string, mood: Mood = 'neutral'): StoryLine => ({ who: 'parcel', text, mood });

type Activity = 'gallery' | 'roulette';

const LAP_LINE = 'Another lap. The casino has rebuilt itself, and it is angrier.';
const SKELETON_LINE = 'The mail pony at the door is all bones now. Lucky does not seem to notice. She never does.';
const SKELETON_END = 'Lucky smiles at the skeleton on the porch. It is the friendliest face she has seen in weeks.';

/** Postmare Parcel gets more battered with every floor: 0 = fine, 4 = a skeleton. */
export const parcelWear = (levelIndex: number): number => Math.max(0, Math.min(4, levelIndex - 1));

const withKeys = (key: string, lines: readonly StoryLine[]): Pick<StoryScene, 'lines' | 'placeKey'> => ({
  placeKey: `story.${key}.place`,
  lines: lines.map((l, i) => ({ ...l, key: l.key ?? `story.${key}.${i}` })),
});

/** Every English story string by dictionary key (collected into the English dictionary). */
export function storyStrings(): Record<string, string> {
  const out: Record<string, string> = { 'story.lap': LAP_LINE, 'story.skeleton': SKELETON_LINE, 'story.skeletonEnd': SKELETON_END };
  for (const [key, scene] of Object.entries(SCENES)) {
    out[`story.${key}.place`] = scene.place;
    scene.lines.forEach((l, i) => (out[`story.${key}.${i}`] = l.text));
    if (scene.gift) {
      out['story.gift.name'] = scene.gift.name;
      out['story.gift.text'] = scene.gift.text;
    }
  }
  return out;
}

const SCENES: Record<string, Omit<StoryScene, 'destination' | 'id' | 'parcelWear'>> = {
  floor1: {
    time: 'dawn', place: 'Ponyville, 6:12 a.m.',
    lines: [
      N('Lucky Streak\'s cottage. On the shelf stands a jar with a cutie mark painted on it. It has been empty for eleven days.'),
      P('Special delivery for Miss Streak! Registered, sealed, and smelling faintly of cheese.', 'happy'),
      L('Cheese? I have not ordered any cheese.', 'surprised'),
      P('It is from a Mr. A. Quill, retired architect of Canterlot Casino. He writes: "Dear Miss Streak. The casino pays out too well. Something under it feeds on the happiness of every gambler. Your sister\'s jar is in the vault, if it is still anything at all. I enclose my plans."'),
      N('Inside the envelope: the original blueprints of the casino. Every wall. Every door. Even the doors that open the wrong way.'),
      L('Then I am going back. This time with a horn, a plan, and a very bad attitude.', 'angry'),
    ],
    gift: { name: 'Blueprint', text: 'Shows enemies through the walls, with the way they are heading. Press TAB to switch it on and off.' },
  },
  floor2: {
    time: 'night', place: 'Ponyville, 2:40 a.m.',
    lines: [
      N('The lobby is quiet again. Lucky is home, apples on the table, hooves in a bucket of ice.'),
      P('Telegram! Mr. Quill says: "The lobby was only the shop front. The Slot Hall is where they take the love. Every machine has a changeling at the lever."'),
      L('So I pull the lever on the changelings.', 'smirk'),
      P('He adds: "Watch for medics. If you leave one alive it patches the rest. And there is a sniper on the gallery. Mind the red line."'),
    ],
  },
  floor3_gallery: {
    time: 'day', place: 'Ponyville, noon',
    lines: [
      N('A pink envelope bursts open on the doorstep and a shower of confetti falls out.'),
      P('Pinkie Pie says there is a secret party room under the casino. Everypony is invited. Nopony was told. Your job: pop everything that moves.'),
      L('Even the guests?', 'surprised'),
      P('Especially not the guests. Aim at the piñatas. The golden ones pay double, and some of them bite.', 'happy'),
    ],
  },
  floor3_roulette: {
    time: 'dusk', place: 'Ponyville, dusk',
    lines: [
      N('A black card slides under the door. No stamp. No sender. It smells of cigars and bad decisions.'),
      P('"The house invites Miss Streak to the Roulette Pit." Twelve spins. Three pads on the floor: red, black, green. The ball decides who stays on their hooves.'),
      L('And the pads that lose?', 'surprised'),
      P('They explode. Quill underlined that part twice.', 'smirk'),
    ],
  },
  floor4: {
    time: 'dusk', place: 'Ponyville, 7:55 p.m.',
    lines: [
      N('The cottage smells of smoke and apple pie. Lucky is bandaging a hoof when the mail pony lands on the roof.'),
      P('Quill again. Discord has been importing guests for his private menagerie. Timberwolves, a lonely Ursa Minor who followed the lights and never left, windigos from the north. And the Royal Guard.'),
      L('The Guard is on his side?', 'surprised'),
      P('They went in as visitors and came out corrupted. Shields up and eyes empty. Do not shoot them from the front.', 'sad'),
      L('Tell me not everything in there is hungry.', 'sad'),
      P('Define hungry.', 'smirk'),
    ],
  },
  floor5: {
    time: 'night', place: 'Ponyville, midnight',
    lines: [
      N('One last letter. The paper is wet, as if somepony was crying on it, or running through chocolate rain.'),
      P('"The vault. The jar is there. So is he. I cannot draw you a plan of Discord. He keeps moving the walls. Bring spare apples. Quill."'),
      L('I always do.', 'smirk'),
      N('Lucky packs the jar-shaped hole in her heart, a thermos, and every weapon she owns.'),
    ],
  },
  epilogue: {
    time: 'dawn', place: 'Ponyville, sunrise',
    lines: [
      N('The jar is back on the shelf. Full of bits. Nopony asks where the cheese came from.'),
      P('Good news! Discord has been sentenced to community service: he is the casino\'s new chocolate-rain mop.', 'happy'),
      L('Then the house loses.', 'happy'),
      P('For now. Mr. Quill says the Spirit of Chaos has a very long memory and a very short temper.', 'sad'),
      N('Lucky Streak puts on her hat, sharpens her horn and looks at the door. The letterbox rattles. There is another envelope.'),
    ],
  },
};

function lapScene(slot: number, activity: Activity): string {
  if (slot === 1) return 'floor1';
  if (slot === 2) return 'floor2';
  if (slot === 3) return activity === 'gallery' ? 'floor3_gallery' : 'floor3_roulette';
  if (slot === 4) return 'floor4';
  return 'floor5';
}

/** The scene shown at home before floor `levelIndex` (1-based; endless laps repeat the five scenes). */
export function storyBefore(levelIndex: number, mode: RunMode, activity: Activity): StoryScene {
  const slot = ((levelIndex - 1) % RUN_LENGTH) + 1;
  const key = lapScene(slot, activity);
  const base = SCENES[key]!;
  const spec = specForLevel(levelIndex, mode, activity);
  const lap = Math.floor((levelIndex - 1) / RUN_LENGTH);
  const keyed = withKeys(key, base.lines);
  let lines = lap > 0 && slot === 1 ? [{ ...N(LAP_LINE), key: 'story.lap' }, ...keyed.lines.slice(1)] : keyed.lines;
  const wear = parcelWear(levelIndex);
  if (wear >= 4) lines = [lines[0]!, { ...N(SKELETON_LINE), key: 'story.skeleton' }, ...lines.slice(1)];
  return {
    id: key,
    ...base,
    ...keyed,
    lines,
    // the blueprint is a one-time gift
    gift: levelIndex === 1 ? base.gift : undefined,
    parcelWear: wear,
    destination: { floor: `Floor ${levelIndex}`, name: spec.name, tagline: spec.tagline, index: levelIndex, theme: spec.theme },
  };
}

/** The ending, shown after the boss and before the victory screen. */
export function epilogue(): StoryScene {
  const base = SCENES.epilogue!;
  const keyed = withKeys('epilogue', base.lines);
  const lines = [...keyed.lines.slice(0, -1), { ...N(SKELETON_END), key: 'story.skeletonEnd' }, ...keyed.lines.slice(-1)];
  return { id: 'epilogue', ...base, ...keyed, lines, parcelWear: 4, destination: null };
}
