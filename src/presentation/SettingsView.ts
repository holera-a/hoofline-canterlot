import type { AudioPort, GameSettings } from '../application/ports';
import type { RunSession } from '../application/RunSession';
import { LANG_NAMES, LANGS } from '../domain/i18n/format';
import { h } from './dom';
import type { Texts } from './texts';

type Slider = 'master' | 'music' | 'sfx' | 'shake';
type Toggle = 'slowmo' | 'story' | 'licensed';

/**
 * The settings screen (main menu and pause, key O): master / music / effects volume, mute,
 * language, camera shake, cool-kill slow motion and story scenes. Values live in the save data
 * (`RunSession.updateSettings`); main.ts applies them to the audio, the camera and the time scale.
 */
export class SettingsView {
  private readonly root: HTMLElement;
  private readonly body: HTMLElement;
  private open = false;

  constructor(parent: HTMLElement, private readonly session: RunSession, private readonly audio: AudioPort, private readonly tx: Texts) {
    this.root = h('div', 'settings', '', parent);
    this.root.hidden = true;
    const box = h('div', 'settings-box', '', this.root);
    tx.bind(h('div', 'settings-title', '', box), () => tx.tr.t('settings.title'));
    this.body = h('div', 'settings-body', '', box);
    tx.bind(h('button', 'btn go settings-close', '', box), () => `<span class="n">&#10005;</span><span>${tx.tr.t('settings.close')}</span><span class="k">ESC</span>`)
      .addEventListener('click', () => this.hide());
    tx.tr.onChange(() => this.open && this.render());
    this.root.addEventListener('click', (e) => e.target === this.root && this.hide());
    // capture phase: while the screen is open, keys do not reach the menus or the game
    window.addEventListener('keydown', (e) => {
      if (!this.open) return;
      if (e.code === 'Escape' || e.code === 'KeyO') this.hide();
      e.stopImmediatePropagation();
    }, true);
  }

  get isOpen(): boolean {
    return this.open;
  }

  show(): void {
    this.open = true;
    this.root.hidden = false;
    this.render();
  }

  hide(): void {
    this.open = false;
    this.root.hidden = true;
    this.audio.play('uiClick');
  }

  toggle(): void {
    if (this.open) this.hide();
    else this.show();
  }

  private get settings(): GameSettings {
    return this.session.save.settings;
  }

  private render(): void {
    const t = (k: string): string => this.tx.tr.t(k);
    const s = this.settings;
    this.body.innerHTML = '';
    const section = (title: string): HTMLElement => {
      const sec = h('div', 'settings-section', '', this.body);
      h('div', 'settings-head', title, sec);
      return sec;
    };
    const row = (parent: HTMLElement, label: string): HTMLElement => {
      const r = h('div', 'settings-row', '', parent);
      h('span', 'settings-label', label, r);
      return h('div', 'settings-ctrl', '', r);
    };
    const slider = (parent: HTMLElement, key: Slider): void => {
      const ctrl = row(parent, t(`settings.${key}`));
      const input = h('input', 'settings-range', '', ctrl);
      input.type = 'range';
      input.min = '0';
      input.max = '100';
      input.value = String(Math.round(s[key] * 100));
      const val = h('span', 'settings-value', `${input.value}%`, ctrl);
      input.style.setProperty('--v', `${input.value}%`);
      input.addEventListener('input', () => {
        val.textContent = `${input.value}%`;
        input.style.setProperty('--v', `${input.value}%`);
        this.session.updateSettings({ [key]: Number(input.value) / 100 });
      });
      // a little sound so the new volume can be heard
      input.addEventListener('change', () => this.audio.play(key === 'music' ? 'cardPick' : key === 'shake' ? 'uiClick' : 'coin'));
    };
    const toggle = (parent: HTMLElement, label: string, on: boolean, flip: () => void): void => {
      const ctrl = row(parent, label);
      const b = h('button', `settings-toggle${on ? ' on' : ''}`, `<i></i><span>${on ? t('settings.on') : t('settings.off')}</span>`, ctrl);
      b.addEventListener('click', () => {
        flip();
        this.audio.play('uiClick');
        this.render();
      });
    };

    const sound = section(t('settings.sound'));
    slider(sound, 'master');
    slider(sound, 'music');
    slider(sound, 'sfx');
    toggle(sound, t('settings.licensed'), s.licensed, () => this.session.updateSettings({ licensed: !this.settings.licensed }));
    toggle(sound, t('settings.mute'), this.audio.muted, () => this.session.rememberMuted(this.audio.toggleMute()));

    const game = section(t('settings.game'));
    const langCtrl = row(game, t('menu.language'));
    for (const lang of LANGS) {
      const b = h('button', `settings-choice${this.tx.tr.lang === lang ? ' on' : ''}`, LANG_NAMES[lang], langCtrl);
      b.addEventListener('click', () => {
        this.audio.play('uiClick');
        this.tx.tr.setLang(lang);
      });
    }
    slider(game, 'shake');
    const flip = (key: Toggle) => () => this.session.updateSettings({ [key]: !this.settings[key] });
    toggle(game, t('settings.slowmo'), s.slowmo, flip('slowmo'));
    toggle(game, t('settings.story'), s.story, flip('story'));
  }
}
