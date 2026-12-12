import { SYMBOLS, type SpinKind, type SymbolId } from '../domain/rules/slotmath';
import type { Texts } from './texts';
import type { AudioPort } from '../application/ports';
import type { RunSession } from '../application/RunSession';
import type { CasinoSession } from '../application/CasinoSession';
import { CoinShower } from './CoinShower';
import type { ElevatorTransition } from './ElevatorTransition';
import { h, setText } from './dom';
import { symbolSvg } from './symbols';

/** When each reel comes to rest (seconds after the lever is pulled). */
const STOP_AT = [1.15, 1.75, 2.45];
/** Average scroll speed in symbols per second (the strips are built long enough for it). */
const SPEED = 22;
/** Short upward "wind-up" before the reels race down. */
const WINDUP = 0.14;
const BULBS_X = 13;
const BULBS_Y = 7;

const randomSymbol = (): SymbolId => SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)]!;

/** Overshoot-and-settle easing: the reel slams past the pay line and bounces back. */
function easeOutBack(u: number, c = 1.25): number {
  const x = u - 1;
  return 1 + (c + 1) * x * x * x + c * x * x;
}

interface Reel {
  readonly window: HTMLElement;
  readonly strip: HTMLElement;
  readonly blur: SVGFEGaussianBlurElement;
  /** Strip position in symbols: the symbol at index `pos` sits on the pay line. */
  pos: number;
  start: number;
  distance: number;
  spinning: boolean;
  lastTick: number;
}

/**
 * The Cashier's Cage between floors: a full-screen, cinematic slot cabinet.
 * Long reel strips scroll with vertical motion blur and stop one after another with an
 * overshoot; marquee bulbs chase around the frame; landings shake the screen; wins rain
 * coins and confetti; cards are dealt face-down and flip over. The RULES stay in
 * `CasinoSession` (application layer): this class only animates, plays UI sounds and
 * forwards input. Reel thuds and fanfares are played by the audio adapter, which listens
 * to the session's `casinoReelStopped` / `casinoResult` events.
 */
export class CasinoView {
  readonly root: HTMLElement;
  private readonly cabinet: HTMLElement;
  private readonly bitsValue: HTMLElement;
  private readonly bitsDelta: HTMLElement;
  private readonly floorTag: HTMLElement;
  private readonly title: HTMLElement;
  private readonly banner: HTMLElement;
  private readonly resultTag: HTMLElement;
  private readonly cards: HTMLElement;
  private readonly lever: HTMLButtonElement;
  private readonly spinBtn: HTMLButtonElement;
  private readonly bonusBtn: HTMLButtonElement;
  private readonly cont: HTMLButtonElement;
  private readonly holdHint: HTMLElement;
  private readonly holds: HTMLButtonElement[] = [];
  private readonly reels: Reel[] = [];
  private readonly coins: CoinShower;
  private spinTime = -1;
  private stopped = 0;
  private lastCasino: CasinoSession | null = null;
  private shownBits = 0;
  private countTimer = 0;
  private bannerTimer = 0;

  private readonly t: (key: string, params?: Readonly<Record<string, string | number>>) => string;

  constructor(parent: HTMLElement, private readonly session: RunSession, private readonly audio: AudioPort, private readonly tx: Texts, private readonly lift: ElevatorTransition) {
    this.t = (key, params) => tx.tr.t(key, params);
    const t = this.t;
    this.root = h('div', 'casino', '', parent);
    this.root.hidden = true;

    // ---- marquee header
    const head = h('div', 'cz-head', '', this.root);
    this.floorTag = h('div', 'cz-floor', '', head);
    const sign = h('div', 'cz-sign', '', head);
    tx.bind(h('div', 'cz-sign-text', '', sign), () => t('casino.sign'));
    tx.bind(h('div', 'cz-sign-sub', '', sign), () => t('casino.signSub'));
    const bits = h('div', 'cz-bits', '', head);
    tx.bind(h('span', 'cz-bits-label', '', bits), () => t('casino.bits'));
    this.bitsValue = h('span', 'cz-bits-value', '0', bits);
    this.bitsDelta = h('span', 'cz-bits-delta', '', bits);

    const main = h('div', 'cz-main', '', this.root);

    // ---- the cabinet
    this.cabinet = h('div', 'cabinet', '', main);
    this.addBulbs(this.cabinet);
    const top = h('div', 'cab-top', '', this.cabinet);
    tx.bind(h('div', 'cab-title', '', top), () => t('casino.cabinet'));
    const glass = h('div', 'cab-glass', '', this.cabinet);
    const reelRow = h('div', 'cab-reels', '', glass);
    // vertical motion blur: one SVG filter per reel, its strength follows the reel speed
    const svgNs = 'http://www.w3.org/2000/svg';
    const defs = document.createElementNS(svgNs, 'svg');
    defs.setAttribute('class', 'cz-filters');
    defs.setAttribute('aria-hidden', 'true');
    reelRow.appendChild(defs);
    for (let i = 0; i < 3; i++) {
      const filter = document.createElementNS(svgNs, 'filter');
      filter.id = `cz-blur-${i}`;
      filter.setAttribute('x', '-10%');
      filter.setAttribute('y', '-50%');
      filter.setAttribute('width', '120%');
      filter.setAttribute('height', '200%');
      const blur = document.createElementNS(svgNs, 'feGaussianBlur');
      blur.setAttribute('stdDeviation', '0 0');
      filter.appendChild(blur);
      defs.appendChild(filter);

      const col = h('div', 'cab-col', '', reelRow);
      const win = h('div', 'cab-reel', '', col);
      const strip = h('div', 'cab-strip', '', win);
      strip.style.filter = `url(#cz-blur-${i})`;
      h('div', 'cab-shade', '', win);
      const hold = h('button', 'cab-hold', '', win);
      hold.addEventListener('click', () => this.hold(i));
      this.holds.push(hold);
      const reel: Reel = { window: win, strip, blur, pos: 1, start: 1, distance: 0, spinning: false, lastTick: 0 };
      this.reels.push(reel);
      this.setStrip(reel, [randomSymbol(), SYMBOLS[(i * 2 + 1) % 6]!, randomSymbol()], 1);
    }
    h('div', 'cab-payline', '<i></i><i></i>', glass);
    this.banner = h('div', 'cz-banner', '', glass);
    tx.bind(h('div', 'cab-paytable', '', this.cabinet), () => t('casino.paytable'));
    // the lever on the side of the cabinet (clickable)
    this.lever = h('button', 'cab-lever', '<i class="rod"></i><i class="ball"></i><i class="base"></i>', this.cabinet);
    this.lever.setAttribute('aria-label', 'Pull the lever');
    this.lever.addEventListener('click', () => this.pull());

    // ---- the counter on the right: result, cards and actions
    const side = h('div', 'cz-side', '', main);
    this.title = h('div', 'cz-title', '', side);
    this.resultTag = h('div', 'cz-result', '', side);
    this.cards = h('div', 'cz-cards', '', side);
    this.holdHint = h('div', 'cz-holdhint', '', side);
    const actions = h('div', 'cz-actions', '', side);
    this.spinBtn = h('button', 'btn gold cz-btn', '', actions);
    this.spinBtn.addEventListener('click', () => this.pull());
    this.bonusBtn = h('button', 'btn gold cz-btn', '', actions);
    this.bonusBtn.addEventListener('click', () => this.bonus());
    this.cont = tx.bind(h('button', 'btn go cz-btn', '', actions), () => `<span class="n">&#9650;</span><span>${t('casino.leave')}</span><span class="k">ENTER</span>`);
    this.cont.addEventListener('click', () => this.leave());

    this.coins = new CoinShower(this.root);
    tx.tr.onChange(() => {
      if (this.active && this.cards.childElementCount) this.renderCards(false);
    });
    window.addEventListener('keydown', (e) => this.onKey(e));
  }

  // ------------------------------------------------------------------ input
  private get active(): boolean {
    return this.session.phase === 'casino' && !!this.session.casino;
  }

  private onKey(e: KeyboardEvent): void {
    if (!this.active || e.repeat) return;
    const c = this.session.casino!;
    if (e.code === 'Space' || e.code === 'KeyR') {
      e.preventDefault();
      this.pull();
    } else if (e.code === 'Enter') {
      if (c.phase === 'done') this.leave();
      else if (c.phase === 'ready') this.pull();
    } else if (e.code === 'KeyB') {
      this.bonus();
    } else if (e.code === 'KeyQ' || e.code === 'KeyW' || e.code === 'KeyE') {
      this.hold(e.code === 'KeyQ' ? 0 : e.code === 'KeyW' ? 1 : 2);
    } else if (/^(Digit|Numpad)[1-3]$/.test(e.code)) {
      this.pick(Number(e.code.slice(-1)) - 1);
    }
  }

  private pull(): void {
    const c = this.session.casino;
    if (!c || !c.spin()) return;
    this.startSpin(c);
  }

  /** Pays for another prize: the reels spin again, everything taken so far is kept. */
  private bonus(): void {
    const c = this.session.casino;
    if (!c || !c.buyAnother()) return;
    this.startSpin(c);
  }

  private hold(i: number): void {
    const c = this.session.casino;
    if (c?.toggleHold(i)) this.audio.play('cardHover');
  }

  private pick(i: number): void {
    const c = this.session.casino;
    if (!c || !c.pick(i)) return;
    this.audio.play('cardPick');
    this.coins.burst(this.cardCenter(i), 40, false);
    this.renderCards(false);
  }

  private leave(): void {
    if (this.session.casino?.phase !== 'done' || this.lift.busy) return;
    this.audio.play('uiClick');
    // the doors close over the casino, the next floor is built behind them
    const next = this.t('common.floor', { n: this.session.levelIndex + 1 });
    this.lift.cover(next, () => this.session.leaveCasino());
  }

  // ------------------------------------------------------------- the reels
  private addBulbs(frame: HTMLElement): void {
    const ring = h('div', 'cab-bulbs', '', frame);
    let n = 0;
    const add = (x: number, y: number): void => {
      const b = h('i', 'bulb', '', ring);
      b.style.left = `${x}%`;
      b.style.top = `${y}%`;
      b.style.setProperty('--i', String(n++));
    };
    // clockwise around the frame so the chase runs in a circle
    for (let i = 0; i < BULBS_X; i++) add((i / (BULBS_X - 1)) * 100, 0);
    for (let i = 1; i < BULBS_Y; i++) add(100, (i / BULBS_Y) * 100);
    for (let i = BULBS_X - 1; i >= 0; i--) add((i / (BULBS_X - 1)) * 100, 100);
    for (let i = BULBS_Y - 1; i >= 1; i--) add(0, (i / BULBS_Y) * 100);
    ring.style.setProperty('--n', String(n));
  }

  private setStrip(reel: Reel, symbols: SymbolId[], pos: number): void {
    reel.strip.innerHTML = symbols.map((s) => `<div class="cab-cell">${symbolSvg(s)}</div>`).join('');
    reel.pos = pos;
    this.place(reel);
  }

  private place(reel: Reel): void {
    reel.strip.style.transform = `translateY(calc((var(--win) - var(--cell)) / 2 - ${reel.pos.toFixed(4)} * var(--cell)))`;
  }

  private startSpin(c: CasinoSession): void {
    this.audio.play('uiClick');
    this.spinTime = 0;
    this.stopped = 0;
    this.cards.innerHTML = '';
    this.resultTag.className = 'cz-result';
    setText(this.resultTag, '');
    this.banner.className = 'cz-banner';
    this.cabinet.classList.remove('win-pair', 'win-jackpot', 'win-alicorn', 'win-mixed');
    this.clearMatches();
    this.root.classList.remove('flash');
    this.lever.classList.remove('pulled');
    void this.lever.offsetWidth;
    this.lever.classList.add('pulled');

    // Build each strip from the top: [neighbour above target, TARGET, random..., CURRENT, neighbour below].
    // The strip then slides DOWN until the target sits on the pay line.
    c.reels!.forEach((target, i) => {
      const reel = this.reels[i]!;
      if (c.lastHeld[i]) {
        reel.spinning = false;
        return;
      }
      const current = this.symbolOnLine(reel);
      const distance = Math.round(SPEED * STOP_AT[i]!) + 1;
      const cells: SymbolId[] = [randomSymbol(), target];
      for (let k = 0; k < distance - 1; k++) cells.push(randomSymbol());
      cells.push(current, randomSymbol());
      reel.start = distance + 1;
      reel.distance = distance;
      reel.spinning = true;
      reel.lastTick = reel.start;
      this.setStrip(reel, cells, reel.start);
      reel.window.classList.remove('landed');
    });
  }

  private symbolOnLine(reel: Reel): SymbolId {
    const cell = reel.strip.children[Math.round(reel.pos)] as HTMLElement | undefined;
    const use = cell?.querySelector('svg')?.dataset.symbol as SymbolId | undefined;
    return use ?? randomSymbol();
  }

  private animateReels(c: CasinoSession, dt: number): void {
    this.spinTime += dt;
    this.reels.forEach((reel, i) => {
      if (!reel.spinning) return;
      const t = this.spinTime;
      const stopAt = STOP_AT[i]!;
      let progress: number;
      if (t < WINDUP) progress = -0.22 * Math.sin((Math.PI * t) / WINDUP); // a little pull upwards first
      else progress = easeOutBack(Math.min(1, (t - WINDUP) / (stopAt - WINDUP)));
      const before = reel.pos;
      reel.pos = reel.start - progress * reel.distance;
      this.place(reel);
      const speed = Math.abs(reel.pos - before) / Math.max(dt, 1 / 240);
      reel.blur.setAttribute('stdDeviation', `0 ${Math.min(14, speed * 0.32).toFixed(1)}`);
      if (Math.floor(reel.pos) !== Math.floor(reel.lastTick)) {
        reel.lastTick = reel.pos;
        this.audio.play('reelTick');
      }
    });
    while (this.stopped < 3 && this.spinTime >= STOP_AT[this.stopped]! + 0.06) {
      const i = this.stopped++;
      const reel = this.reels[i]!;
      if (!reel.spinning) continue; // a held reel simply stays where it was
      reel.spinning = false;
      reel.pos = 1;
      this.place(reel);
      reel.blur.setAttribute('stdDeviation', '0 0');
      reel.window.classList.remove('landed');
      void reel.window.offsetWidth;
      reel.window.classList.add('landed');
      c.reelStopped(i);
      this.shake(i === 2 ? 'big' : 'small');
    }
    if (this.stopped === 3 && this.spinTime > STOP_AT[2]! + 0.3) {
      this.spinTime = -1;
      c.finishSpin();
      this.showResult(c.result!.kind);
      this.showMatches(c);
      this.renderCards(true);
    }
  }

  // ------------------------------------------------------------- effects
  private shake(kind: 'small' | 'big' | 'huge'): void {
    this.root.classList.remove('shake-small', 'shake-big', 'shake-huge');
    void this.root.offsetWidth;
    this.root.classList.add(`shake-${kind}`);
  }

  /** Removes the win highlight and the "wild became..." badges from the reels. */
  private clearMatches(): void {
    for (const reel of this.reels) {
      reel.window.classList.remove('match', 'focus');
      reel.window.querySelector('.cab-wild')?.remove();
    }
  }

  /** Lights the reels that made the combination; a wild crown shows which symbol it became. */
  private showMatches(c: CasinoSession): void {
    this.clearMatches();
    const r = c.result;
    if (!r || !c.reels) return;
    this.reels.forEach((reel, i) => {
      reel.window.classList.toggle('match', r.matched?.[i] ?? false);
      if (c.reels![i] === 'crown' && r.kind !== 'alicorn' && r.wildAs) {
        h('div', 'cab-wild', `<span>${this.t('casino.wild')}</span><i>=</i>${symbolSvg(r.wildAs)}`, reel.window);
      }
    });
  }

  private showResult(kind: SpinKind): void {
    this.cabinet.classList.add(`win-${kind}`);
    this.banner.innerHTML = `<span>${this.t(`result.${kind}`)}</span>`;
    this.banner.className = `cz-banner show ${kind}`;
    this.bannerTimer = kind === 'mixed' ? 1.1 : kind === 'pair' ? 1.6 : 2.6;
    this.resultTag.textContent = this.t(`result.${kind}`);
    this.resultTag.className = `cz-result show ${kind}`;
    const line = this.paylineCenter();
    if (kind === 'pair') this.coins.burst(line, 70, false);
    if (kind === 'jackpot' || kind === 'alicorn') {
      const rainbow = kind === 'alicorn';
      this.coins.burst(line, 160, rainbow);
      this.coins.shower(rainbow ? 3.2 : 2.2, rainbow);
      this.shake('huge');
      this.root.classList.remove('flash');
      void this.root.offsetWidth;
      this.root.classList.add('flash');
    }
  }

  private paylineCenter(): { x: number; y: number } {
    const r = this.reels[1]!.window.getBoundingClientRect();
    const base = this.root.getBoundingClientRect();
    return { x: r.left + r.width / 2 - base.left, y: r.top + r.height / 2 - base.top };
  }

  private cardCenter(i: number): { x: number; y: number } {
    const card = this.cards.children[i] as HTMLElement | undefined;
    const base = this.root.getBoundingClientRect();
    if (!card) return { x: base.width / 2, y: base.height / 2 };
    const r = card.getBoundingClientRect();
    return { x: r.left + r.width / 2 - base.left, y: r.top + r.height / 2 - base.top };
  }

  // ------------------------------------------------------------- cards
  private renderCards(deal: boolean): void {
    const c = this.session.casino!;
    this.cards.innerHTML = '';
    c.cards.forEach((card, i) => {
      const picked = c.picked === card;
      const cls = `cz-card tier${card.tier}${picked ? ' picked' : ''}${c.phase === 'done' && !picked ? ' dim' : ''}${deal ? ' deal' : ' open'}`;
      const el = h('button', cls, '', this.cards);
      el.style.setProperty('--d', `${i * 0.14}s`);
      // which reel this card came from (a wild crown says what it turned into)
      const reelSym = c.reels?.[i];
      const from = reelSym === 'crown'
        ? `${symbolSvg('crown')}<span>${this.t('casino.fromWild', { n: i + 1 })}</span>`
        : `<span>${this.t('casino.fromReel', { n: i + 1 })}</span>`;
      el.innerHTML =
        `<div class="cz-card-in"><div class="cz-face"><div class="card-from">${from}</div><div class="card-tier">${this.t(`tier.${card.tier}`)}</div><div class="card-icon">${symbolSvg(card.cat)}</div>` +
        `<div class="card-title">${this.tx.tr.m(card.titleMsg)}</div><div class="card-text">${this.tx.tr.m(card.textMsg)}</div><div class="card-key">${i + 1}</div></div>` +
        '<div class="cz-back"><b>&#9819;</b></div></div>';
      el.addEventListener('click', () => this.pick(i));
      el.addEventListener('mouseenter', () => {
        this.reels[i]!.window.classList.add('focus');
        if (c.phase === 'choosing') this.audio.play('cardHover');
      });
      el.addEventListener('mouseleave', () => this.reels[i]!.window.classList.remove('focus'));
      if (deal) window.setTimeout(() => this.audio.play('cardFlip'), 380 + i * 140);
    });
  }

  // ------------------------------------------------------------- frame
  update(realDt: number): void {
    const active = this.active;
    this.root.hidden = !active;
    if (!active) {
      this.lastCasino = null;
      this.coins.clear();
      return;
    }
    const c = this.session.casino!;
    const bits = Math.floor(this.session.player.bits);
    if (this.lastCasino !== c) {
      this.lastCasino = c;
      this.spinTime = -1;
      this.cards.innerHTML = '';
      this.resultTag.className = 'cz-result';
      setText(this.resultTag, '');
      this.banner.className = 'cz-banner';
      this.cabinet.className = 'cabinet';
      this.shownBits = bits;
      this.reels.forEach((reel, i) => this.setStrip(reel, [randomSymbol(), SYMBOLS[(i * 2 + 1) % 6]!, randomSymbol()], 1));
      this.clearMatches();
    }
    setText(this.floorTag, this.t('casino.afterFloor', { n: this.session.levelIndex }));

    // the bit counter rolls towards the real value
    if (this.shownBits !== bits) {
      const diff = bits - this.shownBits;
      const step = Math.sign(diff) * Math.max(1, Math.ceil(Math.abs(diff) * Math.min(1, realDt * 7)));
      this.shownBits = Math.abs(step) >= Math.abs(diff) ? bits : this.shownBits + step;
      this.countTimer += realDt;
      if (this.countTimer > 0.04) {
        this.countTimer = 0;
        this.audio.play(diff > 0 ? 'countTick' : 'coin');
      }
      setText(this.bitsDelta, diff > 0 ? `+${diff}` : `${diff}`);
      this.bitsDelta.className = `cz-bits-delta show ${diff > 0 ? 'up' : 'down'}`;
    } else if (this.bitsDelta.classList.contains('show')) {
      this.bitsDelta.className = 'cz-bits-delta';
    }
    setText(this.bitsValue, String(this.shownBits));

    if (this.spinTime >= 0 && c.reels) this.animateReels(c, realDt);
    this.bannerTimer = Math.max(0, this.bannerTimer - realDt);
    if (this.bannerTimer <= 0 && this.banner.classList.contains('show')) this.banner.classList.remove('show');
    this.coins.update(realDt);

    // texts and buttons
    const spinning = c.phase === 'spinning';
    this.cabinet.classList.toggle('spinning', spinning);
    this.cabinet.classList.toggle('idle', c.phase === 'ready');
    if (c.phase === 'ready') {
      setText(this.title, this.t('casino.ready'));
      this.spinBtn.innerHTML = `<span class="n">&#9733;</span><span>${this.t('casino.pull')}</span><span class="k">SPACE</span><small>${this.t('casino.free')}</small>`;
    } else if (c.phase === 'choosing') {
      setText(this.title, this.t('casino.choose'));
      const price = c.totalSpinCost;
      this.spinBtn.innerHTML = `<span class="n">&#8635;</span><span>${this.t('casino.respin')}</span><span class="k">SPACE</span><small>${this.t(c.canSpin ? 'casino.respinHint' : 'casino.respinPoor', { price })}</small>`;
    } else if (c.phase === 'done') {
      setText(this.title, this.t('casino.taken', { prizes: c.prizes.map((p) => this.tx.tr.m(p.titleMsg)).join('  +  ') }));
    } else {
      setText(this.title, this.t('casino.spinning'));
    }
    const choosing = c.phase === 'choosing';
    this.holdHint.hidden = !choosing;
    if (choosing) this.holdHint.innerHTML = this.t('casino.holdHint');
    for (let i = 0; i < 3; i++) {
      const hb = this.holds[i]!;
      hb.classList.toggle('visible', choosing);
      hb.classList.toggle('on', c.held[i]!);
      hb.textContent = this.t(c.held[i] ? 'casino.held' : 'casino.hold', { key: 'QWE'[i]! });
      hb.disabled = !choosing || (!c.held[i] && c.heldCount >= 2);
      this.reels[i]!.window.classList.toggle('held', c.held[i]!);
    }
    this.spinBtn.hidden = c.phase === 'done' || spinning;
    this.spinBtn.disabled = !c.canSpin;
    this.lever.disabled = !c.canSpin;
    this.cont.hidden = c.phase !== 'done';
    this.bonusBtn.hidden = c.phase !== 'done';
    this.bonusBtn.disabled = !c.canBuyAnother;
    this.bonusBtn.innerHTML = `<span class="n">&#9733;</span><span>${this.t('casino.bonus')}</span><span class="k">B</span><small>${this.t(c.canBuyAnother ? 'casino.bonusHint' : 'casino.bonusPoor', { price: c.anotherCost })}</small>`;
  }
}
