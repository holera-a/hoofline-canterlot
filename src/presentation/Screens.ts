import type { AudioPort } from '../application/ports';
import type { RunSession } from '../application/RunSession';
import type { EventBus } from '../application/EventBus';
import { h, setText } from './dom';
import { symbolSvg } from './symbols';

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

  constructor(parent: HTMLElement, bus: EventBus, private readonly session: RunSession, private readonly audio: AudioPort, private readonly launch: LaunchOptions) {
    // ---- title ----
    this.menu = h('div', 'screen menu', '', parent);
    h('div', 'logo-pre', 'MY LITTLE PONY  x  HOTLINE  x  CASINO', this.menu);
    h('h1', 'logo', 'HOOFLINE<br>CANTERLOT', this.menu);
    h('div', 'logo-sub', 'LUCKY STREAK', this.menu);
    h('div', 'menu-symbols', ['apple', 'shoe', 'rainbow', 'gem', 'star', 'crown'].map((s) => symbolSvg(s as 'apple')).join(''), this.menu);
    const buttons = h('div', 'menu-buttons', '', this.menu);
    const full = h('button', 'btn go', 'FULL RUN <small>5 levels, 3-5 min each  [ENTER]</small>', buttons);
    const quick = h('button', 'btn gold', 'QUICK RUN <small>shortened levels, ~7 min  [Q]</small>', buttons);
    full.addEventListener('click', () => this.startRun('full'));
    quick.addEventListener('click', () => this.startRun('quick'));
    this.menuBest = h('div', 'menu-best', '', this.menu);
    h(
      'div', 'menu-help',
      'Clear the building room by room. Every kill pulls the lever: pairs give buffs, triples give power-ups, three crowns make you an ALICORN.<br>' +
        '<b>WASD</b> move · <b>MOUSE</b> aim/fire · <b>SPACE</b> dash · <b>RMB/E</b> kick · <b>1-5</b> weapons · <b>M</b> mute',
      this.menu,
    );
    this.demoTag = h('div', 'demo-tag', 'DEMO MODE: F1 god · F2 weapons · F3 skip level · F4 +bits', parent);
    this.demoTag.hidden = !session.demoEnabled;

    // ---- level intro ----
    this.intro = h('div', 'intro', '', parent);
    this.introNum = h('div', 'intro-num', '', this.intro);
    this.introName = h('div', 'intro-name', '', this.intro);
    this.introTag = h('div', 'intro-tag', '', this.intro);

    // ---- pause ----
    this.pause = h('div', 'screen pause', '<div class="big">PAUSED</div><div class="sub">P / ESC to resume</div>', parent);

    // ---- game over ----
    this.over = h('div', 'screen over', '', parent);
    h('div', 'big red', 'YOU CRASHED OUT', this.over);
    this.overStats = h('div', 'stats', '', this.over);
    const overBtns = h('div', 'menu-buttons', '', this.over);
    this.buyBtn = h('button', 'btn gold', '', overBtns);
    this.buyBtn.addEventListener('click', () => this.buyIn());
    const again = h('button', 'btn go', 'NEW RUN  [R]', overBtns);
    again.addEventListener('click', () => this.startRun(session.mode));
    const toMenu = h('button', 'btn', 'MAIN MENU', overBtns);
    toMenu.addEventListener('click', () => session.backToMenu());

    // ---- victory ----
    this.victory = h('div', 'screen victory', '', parent);
    h('div', 'big gold', 'CHAOS DEFEATED!', this.victory);
    h('div', 'sub', 'Discord is back in his statue. Canterlot Casino is saved... for now.', this.victory);
    this.victoryStats = h('div', 'stats', '', this.victory);
    const vBtns = h('div', 'menu-buttons', '', this.victory);
    h('button', 'btn go', 'ENDLESS MODE  [ENTER]', vBtns).addEventListener('click', () => session.continueEndless());
    h('button', 'btn', 'MAIN MENU', vBtns).addEventListener('click', () => session.backToMenu());

    bus.on('levelStarted', (e) => {
      this.introNum.textContent = `LEVEL ${e.index}`;
      this.introName.textContent = e.name.toUpperCase();
      this.introTag.textContent = e.tagline;
    });

    window.addEventListener('keydown', (e) => this.onKey(e));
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
    const world = s.world;
    this.menu.hidden = !(s.phase === 'menu');
    this.demoTag.hidden = !s.demoEnabled || s.phase === 'menu';
    this.intro.classList.toggle('visible', s.phase === 'level' && !!world && world.phase === 'intro');
    this.pause.hidden = !(s.paused && s.phase === 'level');
    this.over.hidden = s.phase !== 'gameOver';
    this.victory.hidden = s.phase !== 'victory';

    if (!this.menu.hidden) {
      setText(this.menuBest, s.save.highScore > 0 ? `HIGH SCORE ${s.save.highScore.toLocaleString('en-US')}   ·   BEST LEVEL ${s.save.bestFloor}   ·   VICTORIES ${s.save.victories}` : 'No high score yet - be the first!');
    }
    if (!this.over.hidden) {
      this.overStats.innerHTML =
        `<span>SCORE <b>${s.score.toLocaleString('en-US')}</b></span><span>LEVEL <b>${s.levelIndex}</b></span>` +
        `<span>HIGH SCORE <b>${s.save.highScore.toLocaleString('en-US')}</b></span>` + (s.newHighScore ? '<span class="gold">NEW HIGH SCORE!</span>' : '');
      this.buyBtn.hidden = false;
      this.buyBtn.disabled = !s.canBuyIn;
      this.buyBtn.innerHTML = `BUY IN <small>${s.buyInPrice} bits - back to the checkpoint (you have ${Math.floor(s.player.bits)})  [ENTER]</small>`;
    }
    if (!this.victory.hidden) {
      this.victoryStats.innerHTML =
        `<span>SCORE <b>${s.score.toLocaleString('en-US')}</b></span><span>BEST COMBO <b>${s.combo.bestCount}</b></span>` +
        `<span>BUY-INS <b>${s.buyIns}</b></span>` + (s.newHighScore ? '<span class="gold">NEW HIGH SCORE!</span>' : '');
    }
  }
}
