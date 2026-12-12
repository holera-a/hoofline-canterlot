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

const LAP_LINE = "Another lap. The casino rebuilt itself overnight. It's angrier now.";
const SKELETON_LINE = "The thing at the door is just bones now. Lucky doesn't notice. She hasn't noticed anything in weeks.";
const SKELETON_END = "Lucky smiles at the skeleton on her porch. Best company she's had in weeks.";

/** Postmare Parcel gets more battered with every floor: 0 = fine, 4 = a skeleton. */
export const parcelWear = (levelIndex: number): number => Math.max(0, Math.min(4, levelIndex - 1));

/**
 * How messy Lucky's cottage is before floor `homeIndex` (1-based; the epilogue is index 6). The
 * longer she lives the casino life, the filthier the place gets:
 * 0 = tidy-ish, 1 = messy, 2 = filthy, 3 = wrecked. Endless laps stay wrecked.
 */
export const CLUTTER_STAGES = 4;
export function clutterLevel(homeIndex: number): number {
  const stageByHome = [0, 1, 1, 2, 3, 3];
  const i = Math.max(1, Math.floor(homeIndex)) - 1;
  return stageByHome[Math.min(i, stageByHome.length - 1)]!;
}

/** A smooth 0..1 version of the mess (0 = first home, 1 = the wrecked homes), used for the mood. */
export function clutterGrime(homeIndex: number): number {
  const i = Math.max(1, Math.floor(homeIndex));
  return Math.min(1, (i - 1) / 4);
}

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
      N("6:12 a.m. Lucky hasn't slept. On the shelf sits her sister's jar. Empty for eleven days now."),
      P("Morning! Registered letter for Lucky Streak. Sign here. And, um, sorry about the smell. It's cheese. Don't ask me why.", 'happy'),
      L("I didn't order any cheese.", 'surprised'),
      P("It's from some Mr. Quill. He used to build the casino. Listen: 'The place pays out too well. Something down there eats the luck of everyone who plays. Your sister's jar is in the vault. Plans attached.'", 'sad'),
      N('Inside the envelope: the original blueprints of the casino. Every wall, every door. Even the ones that open the wrong way.'),
      L("Fine. I'm going back in. And this time I'm not losing.", 'angry'),
    ],
    gift: { name: 'Blueprint', text: "Shows who's behind the walls and where they're headed. TAB turns it on and off." },
  },
  floor2: {
    time: 'night', place: 'Ponyville, 2:40 a.m.',
    lines: [
      N("2:40 at night. Lucky is home, hooves in a bucket of ice. The doorbell goes."),
      P("Hi. Yes, it's a bandage. No, I don't want to talk about it. Telegram from Quill."),
      P("'The lobby was just the shop front. The real thing is the Slot Hall. There's a changeling behind every machine.'"),
      L("Then I'll pull a few levers.", 'smirk'),
      P("He also says: kill the medics first, they patch everyone else up. And watch out for the red line. That's a sniper. I found out the hard way.", 'sad'),
      N("Parcel steps over an empty bottle on her way out. Neither of them mentions it."),
    ],
  },
  floor3_gallery: {
    time: 'day', place: 'Ponyville, noon',
    lines: [
      N('Noon. Confetti is pouring out of the mailbox.'),
      P("Pinkie Pie says hi! There's a secret party under the casino, and the plan is to pop everything that moves. Her words, not mine.", 'happy'),
      L('Everything? Even the guests?', 'surprised'),
      P("Not the guests. The piñatas. Gold ones pay double. Some of them bite. That's where this came from."),
      N("Something crunches under Parcel's hoof. A poker chip. Or a tooth. It's hard to tell in this light."),
    ],
  },
  floor3_roulette: {
    time: 'dusk', place: 'Ponyville, dusk',
    lines: [
      N('Dusk. A black card slides under the door. No stamp. It smells like cigars.'),
      P("'The house invites Miss Streak to the Roulette Pit.' Twelve spins. Red, black and green pads on the floor. The ball decides who's still standing.", 'sad'),
      L("And the pads that don't win?", 'surprised'),
      P("They blow up. Quill underlined that twice. I'd listen to him. Look at my cap.", 'smirk'),
      N("Something crunches under Parcel's hoof. A poker chip. Or a tooth. It's hard to tell in this light."),
    ],
  },
  floor4: {
    time: 'dusk', place: 'Ponyville, 7:55 p.m.',
    lines: [
      N('Evening. The cottage smells like smoke and apple pie. Lucky is wrapping her hoof when the bell rings.'),
      P("Don't stare, the eye's fine, I've got a spare. Quill again. Discord's been collecting guests for his zoo. Timberwolves. An Ursa Minor. Windigos. And the Royal Guard."),
      L('The Guard? On his side?', 'surprised'),
      P("They went in as visitors and came out wrong. Shields up, eyes empty. Don't shoot them from the front.", 'sad'),
      L("Tell me something in there isn't hungry.", 'sad'),
      P("I could tell you. I'd be lying, though.", 'smirk'),
      P("Nice place. Is that a... no. I'm not going to ask.", 'sad'),
      L("Then don't look at the corner.", 'smirk'),
    ],
  },
  floor5: {
    time: 'night', place: 'Ponyville, midnight',
    lines: [
      N("Midnight. One last letter. The paper is soaked, like somepony cried on it. Or ran through chocolate rain."),
      P("Quill says: 'The vault. The jar's there, and so is he. I can't draw you a map of Discord, he keeps moving the walls. Take extra apples.'"),
      L('I always do.', 'smirk'),
      N('Lucky packs a thermos, every gun she owns, and the hole in her chest shaped exactly like a jar.'),
      N("The flies don't look up. They moved in weeks ago, and they have stopped asking for rent."),
    ],
  },
  epilogue: {
    time: 'dawn', place: 'Ponyville, sunrise',
    lines: [
      N('Sunrise. The jar is back on the shelf, full of bits. Nopony asks where the cheese came from.'),
      P("Good news! Discord got community service. He's mopping chocolate rain off the casino floor now.", 'happy'),
      L('So the house loses. For once.', 'happy'),
      P('For now. Quill says chaos has a long memory and a short fuse.', 'sad'),
      N('The trash bags in the corner have started to look like furniture. Lucky decides to clean up tomorrow. Probably.'),
      N('Lucky puts on her hat and looks at the door. The mail slot rattles. Another envelope.'),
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
