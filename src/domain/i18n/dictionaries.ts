import { EN } from './en';
import type { Lang } from './format';
import { UK } from './uk';

/** All dictionaries by language. English is complete by construction; Ukrainian is checked by tests. */
export const DICTIONARIES: Readonly<Record<Lang, Readonly<Record<string, string>>>> = { en: EN, uk: UK };
