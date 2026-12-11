import { DICTIONARIES } from '../domain/i18n/dictionaries';
import { formatTemplate, type Lang } from '../domain/i18n/format';
import type { Msg, MsgParams } from '../domain/i18n/msg';
import type { Translator } from './ports';

/**
 * The current language and the `t()` lookup. Missing keys fall back to English, then to the key
 * itself (the dictionary tests make sure that never happens in a release).
 */
export class Locale implements Translator {
  private current: Lang;
  private readonly listeners: Array<(lang: Lang) => void> = [];

  constructor(lang: Lang) {
    this.current = lang;
  }

  get lang(): Lang {
    return this.current;
  }

  setLang(lang: Lang): void {
    if (lang === this.current) return;
    this.current = lang;
    for (const l of this.listeners) l(lang);
  }

  onChange(listener: (lang: Lang) => void): void {
    this.listeners.push(listener);
  }

  t(key: string, params?: MsgParams): string {
    const template = DICTIONARIES[this.current][key] ?? DICTIONARIES.en[key] ?? key;
    return formatTemplate(template, params, this.current);
  }

  m(message: Msg): string {
    return this.t(message.key, message.params);
  }
}
