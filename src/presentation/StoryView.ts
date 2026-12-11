import type { AudioPort } from '../application/ports';
import type { RunSession } from '../application/RunSession';
import type { Mood, Speaker, StoryScene } from '../domain/content/story';
import { h } from './dom';
import type { Texts } from './texts';
import { GIFT_ICONS, TICKET_ICON, homeLayers, journeyLayers, ponyBust, type SceneLayers } from './storyArt';

const CHARS_PER_SECOND = 48;
/** How far (px) each layer moves with the mouse: the back barely, the front a lot. */
const DEPTH = { back: 10, mid: 22, front: 40 } as const;
const WIPE_MS = 520;
/**
 * The arrival at home (seconds): the door opens and Lucky walks in, the door closes, somepony knocks,
 * the mail pony walks in, and the dialogue starts. Enter skips it.
 */
const ARRIVAL = { luckyIn: 0.15, doorClose: 1.9, knock: 2.5, parcelIn: 3.3, parcelDoorClose: 4.6, done: 5.0 } as const;

type Step = { kind: 'line'; index: number } | { kind: 'gift' } | { kind: 'ticket' } | { kind: 'end' };
type Place = 'home' | 'journey';

/**
 * The story between floors, staged like a film:
 *  - cinematic letterbox bars, a dissolve-in on every scene and an Art Deco wipe between places
 *  - three SVG layers per place (back / mid / front) that move with the mouse (parallax) and drift
 *  - living details (rain, lightning, dust, fireflies, steam, fire, a flickering lamp; on the train
 *    the landscape rushes past in three speeds)
 *  - two characters with moods per line, idle breathing, blinking, and a mouth that talks while the
 *    typewriter types
 *  - the cottage for the dialogue, the night train with the destination on the horizon for the
 *    ticket, and a sunrise epilogue with a closing card.
 * The text lives in `domain/content/story.ts`; this class only shows it and forwards Enter / click.
 */
export class StoryView {
  readonly root: HTMLElement;
  private readonly stage: HTMLElement;
  private readonly layers: { back: HTMLElement; mid: HTMLElement; front: HTMLElement };
  private readonly wipe: HTMLElement;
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
  private placeNow: Place = 'home';
  private wiping = false;
  private mx = 0;
  private my = 0;
  private time = 0;
  /** Seconds into the arrival sequence (-1 = finished). */
  private arrival = -1;
  private readonly bubble: HTMLElement;
  private readonly portraits: { lucky: HTMLElement; parcel: HTMLElement };

  constructor(parent: HTMLElement, private readonly session: RunSession, private readonly audio: AudioPort, private readonly tx: Texts) {
    this.root = h('div', 'screen story', '', parent);
    this.root.hidden = true;
    this.stage = h('div', 'story-art', '', this.root);
    this.layers = {
      back: h('div', 'story-layer back', '', this.stage),
      mid: h('div', 'story-layer mid', '', this.stage),
      front: h('div', 'story-layer front', '', this.stage),
    };
    const chars = h('div', 'story-stage', '', this.root);
    this.lucky = h('div', 'story-char lucky', ponyBust('lucky'), chars);
    this.parcel = h('div', 'story-char parcel', ponyBust('parcel'), chars);
    h('div', 'story-vignette', '', this.root);
    h('div', 'letterbox top', '', this.root);
    h('div', 'letterbox bottom', '', this.root);
    this.place = h('div', 'story-place', '', this.root);
    this.card = h('div', 'story-card', '', this.root);
    this.bubble = h('div', 'story-bubble', '', this.root);
    // Hotline-Miami style talking heads: a big cartoon close-up of whoever speaks
    const portrait = (who: 'lucky' | 'parcel'): HTMLElement => {
      const el = h('div', `hm-portrait ${who}`, '', this.root);
      h('div', 'hm-bg', '', el);
      h('div', 'hm-face', ponyBust(who), el);
      h('div', 'hm-scan', '', el);
      return el;
    };
    this.portraits = { lucky: portrait('lucky'), parcel: portrait('parcel') };
    this.panel = h('div', 'story-panel', '', this.root);
    this.name = h('div', 'story-name', '', this.panel);
    this.text = h('div', 'story-text', '', this.panel);
    this.hint = h('div', 'story-hint', '', this.panel);
    this.wipe = h('div', 'story-wipe', '<i></i><i></i><i></i>', this.root);
    tx.tr.onChange(() => this.shown && this.render());
    this.root.addEventListener('click', () => this.advance());
    this.root.addEventListener('mousemove', (e) => {
      const r = this.root.getBoundingClientRect();
      this.mx = ((e.clientX - r.left) / r.width) * 2 - 1;
      this.my = ((e.clientY - r.top) / r.height) * 2 - 1;
    });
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
    if (!this.active || this.wiping) return;
    if (this.arrival >= 0) {
      this.finishArrival(); // Enter skips the walk-in
      return;
    }
    const s = this.step;
    // the first press finishes the typewriter, the next one moves on
    if (s.kind === 'line' && this.typed < this.lineText().length) {
      this.typed = this.lineText().length;
      return;
    }
    this.audio.play('uiClick');
    if (this.stepIndex >= this.steps.length - 1) {
      // leaving: close the letterbox, then hand over to the game
      this.wiping = true;
      this.root.classList.add('leaving');
      window.setTimeout(() => {
        this.wiping = false;
        this.root.classList.remove('leaving');
        this.session.finishStory();
      }, 450);
      return;
    }
    this.stepIndex += 1;
    this.typed = 0;
    const next = this.step;
    const wantPlace: Place = next.kind === 'ticket' ? 'journey' : 'home';
    if (wantPlace !== this.placeNow) this.wipeTo(wantPlace);
    else this.render();
  }

  /** The Art Deco wipe: brass panels sweep across, the place changes behind them, they sweep away. */
  private wipeTo(place: Place): void {
    this.wiping = true;
    this.wipe.classList.remove('run');
    void this.wipe.offsetWidth;
    this.wipe.classList.add('run');
    this.audio.play('liftDoors');
    window.setTimeout(() => {
      this.setPlace(place);
      this.render();
    }, WIPE_MS);
    window.setTimeout(() => {
      this.wiping = false;
    }, WIPE_MS * 2);
  }

  private setPlace(place: Place): void {
    const scene = this.shown!;
    this.placeNow = place;
    let art: SceneLayers;
    if (place === 'journey') art = journeyLayers(scene.time, scene.destination?.theme ?? 'lobby');
    else art = homeLayers(scene.time, scene.id === 'epilogue');
    this.layers.back.innerHTML = art.back;
    this.layers.mid.innerHTML = art.mid;
    this.layers.front.innerHTML = art.front;
    this.root.dataset.place = place;
    this.root.classList.remove('enter');
    void this.root.offsetWidth;
    this.root.classList.add('enter');
  }

  private begin(scene: StoryScene): void {
    this.shown = scene;
    this.steps = scene.lines.map((_l, index) => ({ kind: 'line', index }) as Step);
    if (scene.gift) this.steps.push({ kind: 'gift' });
    if (scene.destination) this.steps.push({ kind: 'ticket' });
    else this.steps.push({ kind: 'end' });
    this.stepIndex = 0;
    this.typed = 0;
    this.root.dataset.time = scene.time;
    this.root.dataset.scene = scene.id;
    this.setPlace('home');
    this.render();
    this.startArrival();
  }

  private startArrival(): void {
    this.arrival = 0;
    this.root.classList.add('arriving');
    this.root.classList.remove('lucky-in', 'parcel-in', 'door-open', 'knocking');
    this.bubble.className = 'story-bubble';
  }

  private finishArrival(): void {
    this.arrival = -1;
    this.root.classList.remove('arriving', 'door-open', 'knocking');
    this.root.classList.add('lucky-in', 'parcel-in');
    this.bubble.className = 'story-bubble';
  }

  /** Steps the walk-in: door, hero, knock, mail pony. */
  private updateArrival(dt: number): void {
    const before = this.arrival;
    const t = (this.arrival += dt);
    const passed = (mark: number): boolean => before < mark && t >= mark;
    const root = this.root.classList;
    if (passed(ARRIVAL.luckyIn)) {
      root.add('door-open', 'lucky-in');
      this.audio.play('door');
    }
    if (passed(ARRIVAL.doorClose)) {
      root.remove('door-open');
      this.audio.play('door');
    }
    if (passed(ARRIVAL.knock)) {
      root.add('knocking');
      this.bubble.textContent = this.tx.tr.t('story.knock');
      this.bubble.className = 'story-bubble show';
      this.audio.play('knock');
    }
    if (passed(ARRIVAL.parcelIn)) {
      root.remove('knocking');
      root.add('door-open', 'parcel-in');
      this.bubble.className = 'story-bubble';
      this.audio.play('door');
    }
    if (passed(ARRIVAL.parcelDoorClose)) root.remove('door-open');
    if (t >= ARRIVAL.done) this.finishArrival();
  }

  private render(): void {
    const scene = this.shown!;
    const tr = this.tx.tr;
    const s = this.step;
    this.card.className = 'story-card';
    this.card.innerHTML = '';
    let who: Speaker = 'narrator';
    let mood: Mood = 'neutral';
    if (s.kind === 'line') {
      who = scene.lines[s.index]!.who;
      mood = scene.lines[s.index]!.mood ?? 'neutral';
    } else if (s.kind === 'gift') {
      this.card.innerHTML = `<div class="sc-kicker">${tr.t('story.itemReceived')}</div><div class="sc-icon">${GIFT_ICONS.blueprint}</div><div class="sc-title">${tr.t('story.gift.name')}</div><div class="sc-text">${tr.t('story.gift.text')}</div>`;
      this.card.classList.add('show', 'gift');
      mood = 'happy';
    } else if (s.kind === 'ticket') {
      const d = scene.destination!;
      this.card.innerHTML =
        `<div class="sc-kicker">${tr.t('story.nextStop')}</div><div class="sc-icon small">${TICKET_ICON}</div><div class="sc-floor">${tr.t('common.floor', { n: d.index })}</div>` +
        `<div class="sc-title">${tr.t(`level.${d.theme}.name`)}</div><div class="sc-text">${tr.t(`level.${d.theme}.tagline`)}</div>`;
      this.card.classList.add('show', 'ticket');
    } else {
      this.card.innerHTML = `<div class="sc-kicker">${tr.t('story.endKicker')}</div><div class="sc-title end">${tr.t('story.endTitle')}</div><div class="sc-text">${tr.t('story.endText')}</div>`;
      this.card.classList.add('show', 'end');
    }
    // the speaker gets the mood of the line; the listener keeps a calm face
    this.lucky.dataset.mood = who === 'lucky' ? mood : s.kind === 'gift' || s.kind === 'end' ? 'happy' : 'neutral';
    this.parcel.dataset.mood = who === 'parcel' ? mood : 'neutral';
    this.panel.classList.toggle('narration', who === 'narrator');
    this.panel.classList.toggle('card-step', s.kind !== 'line');
    this.name.textContent = who === 'narrator' ? '' : tr.t(`story.who.${who}`);
    this.name.hidden = who === 'narrator';
    this.lucky.classList.toggle('speaking', who === 'lucky');
    this.parcel.classList.toggle('speaking', who === 'parcel');
    // the close-up portrait of the speaker pops in with a glitch
    for (const key of ['lucky', 'parcel'] as const) {
      const el = this.portraits[key];
      const on = who === key && this.placeNow === 'home';
      el.dataset.mood = key === 'lucky' ? this.lucky.dataset.mood : this.parcel.dataset.mood;
      if (on && !el.classList.contains('show')) {
        el.classList.remove('glitch');
        void el.offsetWidth;
        el.classList.add('glitch');
      }
      el.classList.toggle('show', on);
    }
    this.root.classList.toggle('talk-l', who === 'lucky');
    this.root.classList.toggle('talk-p', who === 'parcel');
    const last = this.stepIndex >= this.steps.length - 1;
    this.hint.innerHTML = tr.t(last ? (scene.destination ? 'story.hintBoard' : 'story.hintEnd') : 'story.hint');
    this.place.textContent = this.placeNow === 'journey' ? tr.t('story.onTheTrain') : scene.placeKey ? tr.t(scene.placeKey) : scene.place;
    this.place.classList.remove('pop');
    void this.place.offsetWidth;
    this.place.classList.add('pop');
  }

  update(realDt: number): void {
    const active = this.active;
    this.root.hidden = !active;
    if (!active) {
      this.shown = null;
      return;
    }
    if (this.shown !== this.session.story) this.begin(this.session.story!);
    this.time += realDt;
    if (this.arrival >= 0) {
      this.updateArrival(realDt);
      return; // the dialogue waits until everypony is in the room
    }

    // parallax: layers follow the mouse at different depths, plus a slow cinematic drift
    const driftX = Math.sin(this.time * 0.13) * 6;
    const driftY = Math.cos(this.time * 0.11) * 4;
    for (const key of ['back', 'mid', 'front'] as const) {
      const d = DEPTH[key];
      this.layers[key].style.transform = `translate3d(${(-this.mx * d + driftX * (d / 20)).toFixed(1)}px, ${(-this.my * d * 0.5 + driftY * (d / 20)).toFixed(1)}px, 0) scale(1.06)`;
    }
    const cx = (-this.mx * 30).toFixed(1);
    this.lucky.style.setProperty('--px', `${cx}px`);
    this.parcel.style.setProperty('--px', `${cx}px`);

    const s = this.step;
    let talking = false;
    if (s.kind === 'line') {
      const full = this.lineText();
      if (this.typed < full.length) {
        const before = Math.floor(this.typed);
        this.typed = Math.min(full.length, this.typed + realDt * CHARS_PER_SECOND);
        if (Math.floor(this.typed / 3) !== Math.floor(before / 3)) this.audio.play('slotTick');
        talking = true;
      }
      const shownText = full.slice(0, Math.floor(this.typed));
      if (this.text.textContent !== shownText) this.text.textContent = shownText;
    } else {
      const key = s.kind === 'ticket' ? 'story.ticketLine' : s.kind === 'end' ? 'story.endLine' : 'story.giftLine';
      const t = this.tx.tr.t(key);
      if (this.text.textContent !== t) this.text.textContent = t;
    }
    this.lucky.classList.toggle('talking', talking && this.lucky.classList.contains('speaking'));
    this.parcel.classList.toggle('talking', talking && this.parcel.classList.contains('speaking'));
    this.portraits.lucky.classList.toggle('talking', talking && this.lucky.classList.contains('speaking'));
    this.portraits.parcel.classList.toggle('talking', talking && this.parcel.classList.contains('speaking'));
  }
}
