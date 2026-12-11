import type { MsgParams } from './msg';

/** The languages of the game. */
export type Lang = 'en' | 'uk';
export const LANGS: readonly Lang[] = ['en', 'uk'];

/** Name of each language written in that language (for the language switch). */
export const LANG_NAMES: Readonly<Record<Lang, string>> = { en: 'English', uk: 'Українська' };

/**
 * Index of the plural form for `n`:
 *  - English: 0 = one, 1 = other
 *  - Ukrainian: 0 = one (1, 21, 31...), 1 = few (2-4, 22-24...), 2 = many (0, 5-20, 25-30...)
 */
export function pluralForm(lang: Lang, n: number): number {
  const abs = Math.abs(n);
  if (lang === 'en') return abs === 1 ? 0 : 1;
  if (!Number.isInteger(abs)) return 1; // fractions use the "few" form in Ukrainian (2,5 яблука)
  const mod10 = abs % 10;
  const mod100 = abs % 100;
  if (mod10 === 1 && mod100 !== 11) return 0;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 1;
  return 2;
}

/**
 * Fills a template:
 *  - `{name}` inserts a parameter
 *  - `{name|one|other}` (English) or `{name|one|few|many}` (Ukrainian) picks the word form that
 *    agrees with the number `name`, e.g. `{n} {n|apple|apples}` or `{n} {n|яблуко|яблука|яблук}`
 */
export function formatTemplate(template: string, params: MsgParams | undefined, lang: Lang): string {
  return template.replace(/\{(\w+)((?:\|[^|{}]*)*)\}/g, (whole, name: string, forms: string) => {
    const value = params?.[name];
    if (value === undefined) return whole;
    if (!forms) return String(value);
    const options = forms.slice(1).split('|');
    const n = typeof value === 'number' ? value : Number(value);
    return options[Math.min(options.length - 1, pluralForm(lang, n))] ?? '';
  });
}

/** Placeholders used by a template (parameter names), for the dictionary consistency tests. */
export function placeholders(template: string): string[] {
  return [...new Set([...template.matchAll(/\{(\w+)(?:\|[^{}]*)?\}/g)].map((m) => m[1]!))].sort();
}
