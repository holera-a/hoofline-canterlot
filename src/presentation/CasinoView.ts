import { TIER_NAMES } from '../domain/content/upgrades';
import { RESULT_TITLES, SYMBOLS } from '../domain/rules/slotmath';
import type { AudioPort } from '../application/ports';
import type { RunSession } from '../application/RunSession';
import { h, setText } from './dom';
import { symbolSvg, SYMBOL_NAMES } from './symbols';

const STOP_AT = [0.7, 1.15, 1.6]; // seconds after the lever is pulled

/**
 * The Cashier's Cage between levels: an animated three-reel slot machine,
 * three upgrade cards and a re-spin button. The RULES live in `CasinoSession`
 * (application layer); this class only animates and forwards clicks.
 */
export class CasinoView {
  readonly root: HTMLElement;
  private readonly bits: HTMLElement;
  private readonly title: HTMLElement;
  private readonly reels: HTMLElement[] = [];
  private readonly holds: HTMLButtonElement[] = [];
  private readonly lever: HTMLButtonElement;
  private readonly result: HTMLElement;
  private readonly cards: HTMLElement;
  private readonly cont: HTMLButtonElement;
  private readonly bonusBtn: HTMLButtonElement;
  private readonly machine: HTMLElement;
  private spinTime = -1;
  private stopped = 0;
  private tick = 0;
  private lastCasino: unknown = null;

  constructor(parent: HTMLElement, private readonly session: RunSession, private readonly audio: AudioPort) {
    this.root = h('div', 'screen casino', '', parent);
    this.root.hidden = true;
    h('div', 'casino-sign', "CASHIER'S CAGE", this.root);
    this.bits = h('div', 'casino-bits', '', this.root);
    this.machine = h('div', 'machine', '', this.root);
    const frame = h('div', 'machine-reels', '', this.machine);
    for (let i = 0; i < 3; i++) {
      const col = h('div', 'reel-col', '', frame);
      this.reels.push(h('div', 'big-reel', symbolSvg(SYMBOLS[i]!), col));
      const hold = h('button', 'hold', '', col);
      hold.addEventListener('click', () => this.hold(i));
      this.holds.push(hold);
    }
    this.lever = h('button', 'btn gold', '', this.machine);
    this.lever.addEventListener('click', () => this.pull());
    this.title = h('div', 'casino-title', '', this.root);
    this.result = h('div', 'casino-result', '', this.root);
    this.cards = h('div', 'cards', '', this.root);
    this.bonusBtn = h('button', 'btn gold bonus', '', this.root);
    this.bonusBtn.addEventListener('click', () => this.bonus());
    this.cont = h('button', 'btn go', 'TAKE THE ELEVATOR  [ENTER]', this.root);
    this.cont.addEventListener('click', () => this.leave());
    window.addEventListener('keydown', (e) => this.onKey(e));
  }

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
    this.spinTime = 0;
    this.stopped = 0;
    this.cards.innerHTML = '';
    this.result.className = 'casino-result';
    setText(this.result, '');
    this.audio.play('uiClick');
  }

  /** Pays for the second prize: the reels spin again, the first upgrade is kept. */
  private bonus(): void {
    const c = this.session.casino;
    if (!c || !c.buyBonus()) return;
    this.spinTime = 0;
    this.stopped = 0;
    this.cards.innerHTML = '';
    this.result.className = 'casino-result';
    setText(this.result, '');
    this.audio.play('uiClick');
  }

  private hold(i: number): void {
    const c = this.session.casino;
    if (c?.toggleHold(i)) this.audio.play('cardHover');
  }

  private pick(i: number): void {
    const c = this.session.casino;
    if (!c || !c.pick(i)) return;
    this.audio.play('cardPick');
    this.renderCards();
  }

  private leave(): void {
    if (this.session.casino?.phase !== 'done') return;
    this.audio.play('uiClick');
    this.session.leaveCasino();
  }

  private renderCards(): void {
    const c = this.session.casino!;
    this.cards.innerHTML = '';
    c.cards.forEach((card, i) => {
      const picked = c.picked === card;
      const el = h('button', `card tier${card.tier}${picked ? ' picked' : ''}${c.phase === 'done' && !picked ? ' dim' : ''}`, '', this.cards);
      el.innerHTML =
        `<div class="card-tier">${TIER_NAMES[card.tier]}</div><div class="card-icon">${symbolSvg(card.cat)}</div>` +
        `<div class="card-title">${card.title}</div><div class="card-text">${card.text}</div><div class="card-key">${i + 1}</div>`;
      el.addEventListener('click', () => this.pick(i));
      el.addEventListener('mouseenter', () => c.phase === 'choosing' && this.audio.play('cardHover'));
    });
  }

  update(realDt: number): void {
    const active = this.active;
    this.root.hidden = !active;
    if (!active) {
      this.lastCasino = null;
      return;
    }
    const c = this.session.casino!;
    if (this.lastCasino !== c) {
      this.lastCasino = c;
      this.spinTime = -1;
      this.cards.innerHTML = '';
      this.result.className = 'casino-result';
      setText(this.result, '');
      for (let i = 0; i < 3; i++) this.reels[i]!.innerHTML = symbolSvg(SYMBOLS[(i * 2 + 1) % 6]!);
    }
    setText(this.bits, `${Math.floor(this.session.player.bits)} BITS`);

    // reel animation
    if (this.spinTime >= 0 && c.reels) {
      this.spinTime += realDt;
      this.tick += realDt;
      if (this.tick > 0.06) {
        this.tick = 0;
        this.audio.play('slotTick');
        for (let i = this.stopped; i < 3; i++) if (!c.lastHeld[i]) this.reels[i]!.innerHTML = symbolSvg(SYMBOLS[Math.floor(Math.random() * 6)]!);
      }
      while (this.stopped < 3 && this.spinTime >= STOP_AT[this.stopped]!) {
        const i = this.stopped++;
        if (c.lastHeld[i]) continue; // a held reel simply stays where it was
        this.reels[i]!.innerHTML = symbolSvg(c.reels[i]!);
        this.reels[i]!.classList.remove('land');
        void this.reels[i]!.offsetWidth;
        this.reels[i]!.classList.add('land');
        this.audio.play('slotStop');
      }
      if (this.stopped === 3 && this.spinTime > STOP_AT[2]! + 0.25) {
        this.spinTime = -1;
        c.finishSpin();
        const r = c.result!;
        setText(this.result, RESULT_TITLES[r.kind]);
        this.result.className = `casino-result show ${r.kind}`;
        this.audio.play(r.kind === 'mixed' ? 'slotStop' : r.kind === 'pair' ? 'slotWin' : 'slotJackpot');
        this.renderCards();
      }
    }

    // texts and buttons
    const spinning = c.phase === 'spinning';
    this.machine.classList.toggle('spinning', spinning);
    if (c.phase === 'ready') {
      setText(this.title, 'Pull the lever for your first free spin! Better symbols = better upgrades.');
      this.lever.textContent = 'PULL THE LEVER  [SPACE]';
    } else if (c.phase === 'choosing') {
      setText(this.title, 'PICK ONE  [1] [2] [3]  -  or gamble on. HOLD [Q][W][E] keeps a reel: +10 bits each');
      const price = c.totalSpinCost;
      this.lever.textContent = c.canSpin ? `RE-SPIN  -  ${price} BITS` : `RE-SPIN  -  ${price} BITS (not enough)`;
    } else if (c.phase === 'done') {
      setText(this.title, `Upgrade acquired: ${c.prizes.map((p) => p.title).join('  +  ')}`);
      this.lever.textContent = '-';
    } else {
      setText(this.title, '...');
    }
    for (let i = 0; i < 3; i++) {
      const hb = this.holds[i]!;
      hb.hidden = c.phase !== 'choosing';
      hb.classList.toggle('on', c.held[i]!);
      hb.textContent = c.held[i] ? `HELD [${'QWE'[i]}]` : `HOLD [${'QWE'[i]}]`;
      hb.disabled = !c.held[i] && c.heldCount >= 2;
      this.reels[i]!.classList.toggle('held', c.held[i]!);
    }
    this.lever.hidden = c.phase === 'done';
    this.lever.disabled = !c.canSpin;
    this.cont.hidden = c.phase !== 'done';
    this.bonusBtn.hidden = c.phase !== 'done' || c.bonusTaken;
    this.bonusBtn.disabled = !c.canBonus;
    this.bonusBtn.textContent = c.canBonus ? `SECOND PRIZE  -  ${c.bonusCost} BITS  [B]` : `SECOND PRIZE  -  ${c.bonusCost} BITS (not enough)`;
    this.root.dataset.symbol = c.result ? SYMBOL_NAMES[c.reels![0]!] : '';
  }
}
