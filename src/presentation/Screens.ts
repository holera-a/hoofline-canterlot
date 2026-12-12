import type { AudioPort } from '../application/ports';
import type { RunSession } from '../application/RunSession';
import type { EventBus } from '../application/EventBus';
import { LANG_NAMES, LANGS } from '../domain/i18n/format';
import { h, setHtml, setText } from './dom';
import type { Texts } from './texts';
import type { SettingsView } from './SettingsView';

/** Title screen, level intro card, pause, game over and victory screens. */
export interface LaunchOptions {
  /** Fixed RNG seed (?seed=) so a demo is reproducible. */
  seed?: number;
  /** Level to start at (?level=, demo mode only). */
  startLevel: number;
}

export class Screens {
  private readonly menu: HTMLElement;
  private readonly menuBest: HTMLElement;
  private readonly intro: HTMLElement;
  private readonly introName: HTMLElement;
  private readonly introTag: HTMLElement;
  private readonly introNum: HTMLElement;
  private readonly pause: HTMLElement;
  private readonly over: HTMLElement;
  private readonly overStats: HTMLElement;
  private readonly buyBtn: HTMLButtonElement;
  private readonly victory: HTMLElement;
  private readonly victoryStats: HTMLElement;
  private readonly demoTag: HTMLElement;
  private introTheme = '';
  private introIndex = 0;

  constructor(parent: HTMLElement, bus: EventBus, private readonly session: RunSession, private readonly audio: AudioPort, private readonly launch: LaunchOptions, private readonly tx: Texts, private readonly settings: SettingsView) {
    const t = (key: string, params?: Record<string, string | number>): string => tx.tr.t(key, params);
    // ---- title ----
    this.menu = h('div', 'screen menu', '', parent);
    const col = h('div', 'menu-col', '', this.menu);
    tx.bind(h('div', 'kicker', '', col), () => t('menu.kicker'));
    h('h1', 'logo', '<span class="l1">Hoofline</span><span class="l2">Canterlot</span>', col);
    h('div', 'logo-sub', 'Lucky Streak', col);
    tx.bind(h('div', 'scribble', '', col), () => `<span>${t('menu.note')}</span>`);
    const buttons = h('div', 'menu-buttons', '', col);
    const full = tx.bind(h('button', 'btn go', '', buttons), () => `<span class="n">&#10148;</span><span>${t('menu.full')}</span><span class="k">ENTER</span><small>${t('menu.fullHint')}</small>`);
    const quick = tx.bind(h('button', 'btn gold', '', buttons), () => `<span class="n">&#10148;</span><span>${t('menu.quick')}</span><span class="k">Q</span><small>${t('menu.quickHint')}</small>`);
    const lang = tx.bind(h('button', 'btn lang', '', buttons), () => `<span class="n">&#10148;</span><span>${t('menu.settings')} · ${LANG_NAMES[tx.tr.lang]}</span><span class="k">O</span>`);
    full.addEventListener('click', () => this.startRun('full'));
    quick.addEventListener('click', () => this.startRun('quick'));
    lang.addEventListener('click', () => this.settings.show());
    this.menuBest = h('div', 'menu-best', '', col);
    tx.bind(h('div', 'menu-help', '', col), () => t('menu.help'));
    this.demoTag = tx.bind(h('div', 'demo-tag', '', parent), () => t('menu.demo'));
    this.demoTag.hidden = !session.demoEnabled;

    // ---- level intro ----
    this.intro = h('div', 'intro', '', parent);
    this.introNum = h('div', 'intro-num', '', this.intro);
    this.introName = h('div', 'intro-name', '', this.intro);
    this.introTag = h('div', 'intro-tag', '', this.intro);

    // ---- pause ----
    this.pause = h('div', 'screen pause', '', parent);
    tx.bind(h('div', 'big', '', this.pause), () => t('pause.title'));
    tx.bind(h('div', 'sub', '', this.pause), () => t('pause.resume'));
    const pauseBtns = h('div', 'menu-buttons', '', this.pause);
    tx.bind(h('button', 'btn go', '', pauseBtns), () => `<span class="n">&#9654;</span><span>${t('pause.continue')}</span><span class="k">ESC</span>`)
      .addEventListener('click', () => session.togglePause());
    tx.bind(h('button', 'btn lang', '', pauseBtns), () => `<span class="n">&#9733;</span><span>${t('menu.settings')}</span><span class="k">O</span>`)
      .addEventListener('click', () => this.settings.show());
    tx.bind(h('button', 'btn lang', '', pauseBtns), () => `<span class="n">&#9733;</span><span>${t('menu.language')}: ${LANG_NAMES[tx.tr.lang]}</span><span class="k">L</span>`)
      .addEventListener('click', () => this.cycleLanguage());
    tx.bind(h('button', 'btn', '', pauseBtns), () => `<span class="n">&#9632;</span><span>${t('common.mainMenu')}</span><span class="k"></span>`)
      .addEventListener('click', () => session.backToMenu());

    // ---- game over ----
    this.over = h('div', 'screen over', '', parent);
    tx.bind(h('div', 'big red', '', this.over), () => t('over.title'));
    tx.bind(h('div', 'sub', '', this.over), () => t('over.sub'));
    this.overStats = h('div', 'stats', '', this.over);
    const overBtns = h('div', 'menu-buttons', '', this.over);
    this.buyBtn = h('button', 'btn gold', '', overBtns);
    this.buyBtn.addEventListener('click', () => this.buyIn());
    const again = tx.bind(h('button', 'btn go', '', overBtns), () => `<span class="n">II</span><span>${t('over.newRun')}</span><span class="k">R</span>`);
    again.addEventListener('click', () => this.startRun(session.mode));
    const toMenu = tx.bind(h('button', 'btn', '', overBtns), () => `<span class="n">III</span><span>${t('common.mainMenu')}</span><span class="k"></span>`);
    toMenu.addEventListener('click', () => session.backToMenu());

    // ---- victory ----
    this.victory = h('div', 'screen victory', '', parent);
    tx.bind(h('div', 'big gold', '', this.victory), () => t('victory.title'));
    tx.bind(h('div', 'sub', '', this.victory), () => t('victory.sub'));
    this.victoryStats = h('div', 'stats', '', this.victory);
    const vBtns = h('div', 'menu-buttons', '', this.victory);
    tx.bind(h('button', 'btn go', '', vBtns), () => `<span class="n">I</span><span>${t('victory.endless')}</span><span class="k">ENTER</span>`).addEventListener('click', () => session.continueEndless());
    tx.bind(h('button', 'btn', '', vBtns), () => `<span class="n">II</span><span>${t('common.mainMenu')}</span><span class="k">ESC</span>`).addEventListener('click', () => session.backToMenu());

    bus.on('levelStarted', (e) => {
      this.introIndex = e.index;
      this.introTheme = e.theme;
      this.renderIntro();
    });
    tx.tr.onChange(() => this.renderIntro());

    window.addEventListener('keydown', (e) => this.onKey(e));
  }

  private renderIntro(): void {
    if (!this.introTheme) return;
    const t = this.tx.tr;
    this.introNum.textContent = t.t('common.floor', { n: this.introIndex });
    this.introName.textContent = t.t(`level.${this.introTheme}.name`);
    this.introTag.textContent = t.t(`level.${this.introTheme}.tagline`);
  }

  private cycleLanguage(): void {
    const tr = this.tx.tr;
    const next = LANGS[(LANGS.indexOf(tr.lang) + 1) % LANGS.length]!;
    this.audio.play('uiClick');
    tr.setLang(next);
  }

  private startRun(mode: 'full' | 'quick'): void {
    this.audio.play('uiClick');
    this.session.startRun(mode, this.launch.seed, this.session.demoEnabled ? this.launch.startLevel : 1);
  }

  private buyIn(): void {
    if (this.session.buyIn()) this.audio.play('coin');
  }

  private onKey(e: KeyboardEvent): void {
    if (e.repeat) return;
    const s = this.session;
    const inMenu = (s.phase === 'menu' && s.attract) || (s.paused && s.phase === 'level');
    if (e.code === 'KeyO' && inMenu) {
      this.settings.show();
      return;
    }
    if (e.code === 'KeyL' && inMenu) {
      this.cycleLanguage();
      return;
    }
    if (s.phase === 'menu' && s.attract) {
      if (e.code === 'Enter' || e.code === 'Space') this.startRun('full');
      else if (e.code === 'KeyQ') this.startRun('quick');
    } else if (s.phase === 'gameOver') {
      if (e.code === 'Enter') {
        if (s.canBuyIn) this.buyIn();
        else this.startRun(s.mode);
      }
    } else if (s.phase === 'victory') {
      if (e.code === 'Enter') s.continueEndless();
      else if (e.code === 'Escape') s.backToMenu();
    }
  }

  update(): void {
    const s = this.session;
    const t = (key: string, params?: Record<string, string | number>): string => this.tx.tr.t(key, params);
    const num = (n: number): string => n.toLocaleString(this.tx.tr.lang === 'uk' ? 'uk-UA' : 'en-US');
    const world = s.world;
    this.menu.hidden = !(s.phase === 'menu');
    this.demoTag.hidden = !s.demoEnabled || s.phase === 'menu';
    this.intro.classList.toggle('visible', s.phase === 'level' && !!world && world.phase === 'intro');
    this.pause.hidden = !(s.paused && s.phase === 'level');
    this.over.hidden = s.phase !== 'gameOver';
    this.victory.hidden = s.phase !== 'victory';

    if (!this.menu.hidden) {
      setText(this.menuBest, s.save.highScore > 0
        ? t('menu.record', { score: num(s.save.highScore), floor: s.save.bestFloor, wins: s.save.victories })
        : t('menu.noRecord'));
    }
    const record = s.newHighScore ? `<span class="gold">** ${t('stats.newRecord')} **</span>` : '';
    if (!this.over.hidden) {
      setHtml(this.overStats,
        `<span>${t('stats.score')}<b>${num(s.score)}</b></span><span>${t('stats.floorReached')}<b>${s.levelIndex}</b></span>` +
        `<span>${t('stats.houseRecord')}<b>${num(s.save.highScore)}</b></span>` + record);
      this.buyBtn.hidden = false;
      this.buyBtn.disabled = !s.canBuyIn;
      setHtml(this.buyBtn, `<span class="n">&#10148;</span><span>${t('over.buyIn')}</span><span class="k">ENTER</span><small>${t('over.buyInHint', { price: s.buyInPrice, bits: Math.floor(s.player.bits) })}</small>`);
    }
    if (!this.victory.hidden) {
      setHtml(this.victoryStats,
        `<span>${t('stats.score')}<b>${num(s.score)}</b></span><span>${t('stats.bestCombo')}<b>${s.combo.bestCount}</b></span>` +
        `<span>${t('stats.buyIns')}<b>${s.buyIns}</b></span>` + record);
    }
  }
}
