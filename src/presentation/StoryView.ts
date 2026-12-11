import type { AudioPort } from '../application/ports';
import type { RunSession } from '../application/RunSession';
import type { Speaker, StoryScene } from '../domain/content/story';
import { h } from './dom';
import { GIFT_ICONS, TICKET_ICON, homeScene, ponyBust } from './storyArt';

const CHARS_PER_SECOND = 48;
const NAMES: Record<Speaker, string> = { narrator: '', lucky: 'Lucky Streak', parcel: 'Postmare Parcel' };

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

  constructor(parent: HTMLElement, private readonly session: RunSession, private readonly audio: AudioPort) {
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
    this.hint = h('div', 'story-hint', 'ENTER &middot; continue &nbsp;&nbsp; ESC &middot; skip', this.panel);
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
    return s.kind === 'line' ? this.shown!.lines[s.index]!.text : '';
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
    this.place.textContent = scene.place;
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
      this.card.innerHTML = `<div class="sc-kicker">ITEM RECEIVED</div><div class="sc-icon">${GIFT_ICONS.blueprint}</div><div class="sc-title">${g.name}</div><div class="sc-text">${g.text}</div>`;
      this.card.classList.add('show', 'gift');
    } else {
      const d = scene.destination!;
      this.card.innerHTML =
        `<div class="sc-kicker">NEXT STOP</div><div class="sc-icon small">${TICKET_ICON}</div><div class="sc-floor">${d.floor}</div>` +
        `<div class="sc-title">${d.name}</div><div class="sc-text">${d.tagline}</div>`;
      this.card.classList.add('show', 'ticket');
    }
    this.panel.classList.toggle('narration', who === 'narrator');
    this.panel.classList.toggle('card-step', s.kind !== 'line');
    this.name.textContent = NAMES[who];
    this.name.hidden = who === 'narrator';
    this.lucky.classList.toggle('speaking', who === 'lucky');
    this.parcel.classList.toggle('speaking', who === 'parcel');
    this.root.classList.toggle('talk-l', who === 'lucky');
    this.root.classList.toggle('talk-p', who === 'parcel');
    const last = this.stepIndex >= this.steps.length - 1;
    this.hint.innerHTML = last ? 'ENTER &middot; ' + (scene.destination ? 'board the train' : 'the end') : 'ENTER &middot; continue &nbsp;&nbsp; ESC &middot; skip';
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
      const t = this.shown!.destination && s.kind === 'ticket' ? 'Press ENTER to go.' : 'Take it. You will need it.';
      if (this.text.textContent !== t) this.text.textContent = t;
    }
  }
}
