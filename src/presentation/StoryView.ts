import type { AudioPort } from '../application/ports';
import type { RunSession } from '../application/RunSession';
import type { Speaker, StoryScene } from '../domain/content/story';
import { h } from './dom';
import type { Texts } from './texts';
import { GIFT_ICONS, TICKET_ICON, homeScene, ponyBust } from './storyArt';

const CHARS_PER_SECOND = 48;

type Step = { kind: 'line'; index: number } | { kind: 'gift' } | { kind: 'ticket' };

/**
 * The home scene between floors: the cottage, two characters, a typewriter dialogue, an item card
 * (the Blueprint on the first visit) and a ticket that says where Lucky goes next. The text lives in
 * `domain/content/story.ts`; this class only shows it and forwards Enter / click.
 */
export class StoryView {
  readonly root: HTMLElement;
  private readonly art: HTMLElement;
  private readonly place: HTMLElement;
  private readonly lucky: HTMLElement;
  private readonly parcel: HTMLElement;
  private readonly panel: HTMLElement;
  private readonly name: HTMLElement;
  private readonly text: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly card: HTMLElement;
  private shown: StoryScene | null = null;
  private steps: Step[] = [];
  private stepIndex = 0;
  private typed = 0;

  constructor(parent: HTMLElement, private readonly session: RunSession, private readonly audio: AudioPort, private readonly tx: Texts) {
    this.root = h('div', 'screen story', '', parent);
    this.root.hidden = true;
    this.art = h('div', 'story-art', '', this.root);
    this.place = h('div', 'story-place', '', this.root);
    const stage = h('div', 'story-stage', '', this.root);
    this.lucky = h('div', 'story-char lucky', ponyBust('lucky'), stage);
    this.parcel = h('div', 'story-char parcel', ponyBust('parcel'), stage);
    this.card = h('div', 'story-card', '', this.root);
    this.panel = h('div', 'story-panel', '', this.root);
    this.name = h('div', 'story-name', '', this.panel);
    this.text = h('div', 'story-text', '', this.panel);
    this.hint = h('div', 'story-hint', '', this.panel);
    tx.tr.onChange(() => this.shown && this.render());
    this.root.addEventListener('click', () => this.advance());
    window.addEventListener('keydown', (e) => this.onKey(e));
  }

  private get active(): boolean {
    return this.session.phase === 'story' && !!this.session.story;
  }

  private onKey(e: KeyboardEvent): void {
    if (!this.active || e.repeat) return;
    if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      this.advance();
    } else if (e.code === 'Escape') {
      this.audio.play('uiClick');
      this.session.finishStory();
    }
  }

  private get step(): Step {
    return this.steps[this.stepIndex]!;
  }

  private lineText(): string {
    const s = this.step;
    if (s.kind !== 'line') return '';
    const line = this.shown!.lines[s.index]!;
    return line.key ? this.tx.tr.t(line.key) : line.text;
  }

  private advance(): void {
    if (!this.active) return;
    const s = this.step;
    // the first press finishes the typewriter, the next one moves on
    if (s.kind === 'line' && this.typed < this.lineText().length) {
      this.typed = this.lineText().length;
      return;
    }
    this.audio.play('uiClick');
    if (this.stepIndex >= this.steps.length - 1) {
      this.session.finishStory();
      return;
    }
    this.stepIndex += 1;
    this.typed = 0;
    this.render();
  }

  private begin(scene: StoryScene): void {
    this.shown = scene;
    this.steps = scene.lines.map((_l, index) => ({ kind: 'line', index }) as Step);
    if (scene.gift) this.steps.push({ kind: 'gift' });
    if (scene.destination) this.steps.push({ kind: 'ticket' });
    this.stepIndex = 0;
    this.typed = 0;
    this.art.innerHTML = homeScene(scene.time);
    this.place.textContent = scene.placeKey ? this.tx.tr.t(scene.placeKey) : scene.place;
    this.root.dataset.time = scene.time;
    this.render();
  }

  private render(): void {
    const scene = this.shown!;
    const s = this.step;
    this.card.className = 'story-card';
    this.card.innerHTML = '';
    let who: Speaker = 'narrator';
    if (s.kind === 'line') {
      who = scene.lines[s.index]!.who;
    } else if (s.kind === 'gift') {
      const g = scene.gift!;
      void g;
      this.card.innerHTML = `<div class="sc-kicker">${this.tx.tr.t('story.itemReceived')}</div><div class="sc-icon">${GIFT_ICONS.blueprint}</div><div class="sc-title">${this.tx.tr.t('story.gift.name')}</div><div class="sc-text">${this.tx.tr.t('story.gift.text')}</div>`;
      this.card.classList.add('show', 'gift');
    } else {
      const d = scene.destination!;
      this.card.innerHTML =
        `<div class="sc-kicker">${this.tx.tr.t('story.nextStop')}</div><div class="sc-icon small">${TICKET_ICON}</div><div class="sc-floor">${this.tx.tr.t('common.floor', { n: d.index })}</div>` +
        `<div class="sc-title">${this.tx.tr.t(`level.${d.theme}.name`)}</div><div class="sc-text">${this.tx.tr.t(`level.${d.theme}.tagline`)}</div>`;
      this.card.classList.add('show', 'ticket');
    }
    this.panel.classList.toggle('narration', who === 'narrator');
    this.panel.classList.toggle('card-step', s.kind !== 'line');
    this.name.textContent = who === 'narrator' ? '' : this.tx.tr.t(`story.who.${who}`);
    this.name.hidden = who === 'narrator';
    this.lucky.classList.toggle('speaking', who === 'lucky');
    this.parcel.classList.toggle('speaking', who === 'parcel');
    this.root.classList.toggle('talk-l', who === 'lucky');
    this.root.classList.toggle('talk-p', who === 'parcel');
    const last = this.stepIndex >= this.steps.length - 1;
    this.hint.innerHTML = this.tx.tr.t(last ? (scene.destination ? 'story.hintBoard' : 'story.hintEnd') : 'story.hint');
    this.place.textContent = scene.placeKey ? this.tx.tr.t(scene.placeKey) : scene.place;
  }

  update(realDt: number): void {
    const active = this.active;
    this.root.hidden = !active;
    if (!active) {
      this.shown = null;
      return;
    }
    if (this.shown !== this.session.story) this.begin(this.session.story!);
    const s = this.step;
    if (s.kind === 'line') {
      const full = this.lineText();
      if (this.typed < full.length) {
        const before = Math.floor(this.typed);
        this.typed = Math.min(full.length, this.typed + realDt * CHARS_PER_SECOND);
        if (Math.floor(this.typed / 3) !== Math.floor(before / 3)) this.audio.play('slotTick');
      }
      const shownText = full.slice(0, Math.floor(this.typed));
      if (this.text.textContent !== shownText) this.text.textContent = shownText;
    } else {
      const t = this.tx.tr.t(this.shown!.destination && s.kind === 'ticket' ? 'story.ticketLine' : 'story.giftLine');
      if (this.text.textContent !== t) this.text.textContent = t;
    }
  }
}
