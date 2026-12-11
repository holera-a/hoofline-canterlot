import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Locale } from '../src/application/Locale';
import { DICTIONARIES } from '../src/domain/i18n/dictionaries';
import { formatTemplate, LANGS, placeholders, pluralForm } from '../src/domain/i18n/format';

const EN = DICTIONARIES.en;

describe('dictionaries', () => {
  for (const lang of LANGS) {
    it(`${lang}: has exactly the same keys as English`, () => {
      const dict = DICTIONARIES[lang];
      expect(Object.keys(EN).filter((k) => !(k in dict))).toEqual([]);
      expect(Object.keys(dict).filter((k) => !(k in EN))).toEqual([]);
    });

    it(`${lang}: every text uses the same placeholders as English and is not empty`, () => {
      const dict = DICTIONARIES[lang];
      const bad = Object.keys(EN).filter((k) => !dict[k]?.trim() || placeholders(dict[k]!).join() !== placeholders(EN[k]!).join());
      expect(bad).toEqual([]);
    });
  }

  it('every key used by the code exists in the dictionaries', () => {
    const src = join(__dirname, '..', 'src');
    const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => {
      const p = join(dir, n);
      return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : [];
    });
    const used = new Set<string>();
    for (const f of files(src)) {
      if (f.includes(join('domain', 'i18n'))) continue;
      const text = readFileSync(f, 'utf8');
      for (const m of text.matchAll(/['`]((?:menu|pause|over|victory|stats|hud|wc|reel|banner|round|streak|obj|clear|casino|result|story|common)\.[a-zA-Z0-9_.]+)['`]/g)) used.add(m[1]!);
    }
    expect([...used].filter((k) => !(k in EN))).toEqual([]);
  });
});

describe('formatting', () => {
  it('Ukrainian plural forms', () => {
    expect([1, 2, 5, 11, 21, 22, 25, 112].map((n) => pluralForm('uk', n))).toEqual([0, 1, 2, 2, 0, 1, 2, 2]);
    expect(formatTemplate('{n} {n|біт|біти|бітів}', { n: 3 }, 'uk')).toBe('3 біти');
    expect(formatTemplate('{n} {n|apple|apples}', { n: 1 }, 'en')).toBe('1 apple');
  });

  it('the locale switches language, falls back to English and notifies listeners', () => {
    const locale = new Locale('en');
    let seen = '';
    locale.onChange((l) => (seen = l));
    expect(locale.t('common.floor', { n: 2 })).toBe('Floor 2');
    locale.setLang('uk');
    expect(seen).toBe('uk');
    expect(locale.t('common.floor', { n: 2 })).toBe('Поверх 2');
    expect(locale.m({ key: 'upgrade.gem_payout.text', params: { v: 90 } })).toBe('Отримати 90 бітів просто зараз');
    expect(locale.t('no.such.key')).toBe('no.such.key');
  });

  it('Ukrainian texts use Ukrainian letters (є, і, ї, ґ are allowed, Russian-only letters are not)', () => {
    const russianOnly = /[ыэъё]/i;
    expect(Object.entries(DICTIONARIES.uk).filter(([, v]) => russianOnly.test(v)).map(([k]) => k)).toEqual([]);
  });
});
