/**
 * English text of all game content (weapons, enemies, buffs, levels, upgrades, story), collected
 * from the content tables under stable dictionary keys. The content tables stay the single source
 * of the English wording; other languages translate the same keys.
 */
import { BUFFS } from '../content/buffs';
import { ENEMIES } from '../content/enemies';
import { specForLevel, RUN_LENGTH } from '../content/levels';
import { bossTalkStrings } from '../content/bossTalk';
import { storyStrings } from '../content/story';
import { UPGRADES } from '../content/upgrades';
import { WEAPONS } from '../content/weapons';

export function contentStrings(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const w of Object.values(WEAPONS)) {
    out[`weapon.${w.id}.name`] = w.name;
    out[`weapon.${w.id}.lore`] = w.lore;
  }
  for (const e of Object.values(ENEMIES)) out[`enemy.${e.id}.name`] = e.name;
  for (const b of Object.values(BUFFS)) {
    out[`buff.${b.id}.name`] = b.name;
    out[`buff.${b.id}.text`] = b.text;
  }
  for (const activity of ['gallery', 'roulette'] as const) {
    for (let i = 1; i <= RUN_LENGTH; i++) {
      const spec = specForLevel(i, 'full', activity);
      out[`level.${spec.theme}.name`] = spec.name;
      out[`level.${spec.theme}.tagline`] = spec.tagline;
    }
  }
  for (const u of UPGRADES) {
    out[`upgrade.${u.id}.name`] = u.name;
    out[`upgrade.${u.id}.text`] = u.text;
    if (u.alt) out[`upgrade.${u.id}.alt`] = u.alt.text;
  }
  return { ...out, ...storyStrings(), ...bossTalkStrings() };
}
