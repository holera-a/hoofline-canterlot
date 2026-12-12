import type { AudioPort } from '../application/ports';
import type { RunSession } from '../application/RunSession';
import type { BossTalkId } from '../domain/content/bossTalk';
import { h } from './dom';
import { PixelPortrait } from './PixelPortrait';
import type { Texts } from './texts';

const CHARS_PER_SECOND = 40;

/**
 * Last words of a floor boss, shown over the frozen fight: Lucky's dithered head on the left, the
 * beaten, bleeding boss on the right, a typewriter line between them. Enter / click goes on,
 * Esc skips. The scene data lives in `domain/content/bossTalk.ts`.
 */
export class BossTalkView {
  private readonly root: HTMLElement;
  private readonly portraits: { lucky: HTMLElement; boss: HTMLElement };
  private readonly pixels: { lucky: PixelPortrait; boss: PixelPortrait };
  private readonly bossName: HTMLElement;
  private readonly panel: HTMLElement;
  private readonly name: HTMLElement;
  private readonly text: HTMLElement;
  private shown: RunSession['bossTalk'] = null;
  private index = 0;
  private typed = 0;

  constructor(parent: HTMLElement, private readonly session: RunSession, private readonly audio: AudioPort, private readonly tx: Texts) {
    this.root = h('div', 'screen boss-talk', '', parent);
    this.root.hidden = true;
    h('div', 'bt-blood', '', this.root);
    h('div', 'letterbox top', '', this.root);
    h('div', 'letterbox bottom', '', this.root);
    tx.bind(h('div', 'bt-kicker', '', this.root), () => tx.tr.t('bossTalk.kicker'));
    this.pixels = { lucky: new PixelPortrait('lucky', false), boss: new PixelPortrait('pitBoss', true) };
    const portrait = (key: 'lucky' | 'boss'): HTMLElement => {
      const el = h('div', `hm-portrait ${key === 'lucky' ? 'lucky' : 'parcel boss'}`, '', this.root);
      el.appendChild(this.pixels[key].canvas);
      h('div', 'hm-scan', '', el);
      return el;
    };
    this.portraits = { lucky: portrait('lucky'), boss: portrait('boss') };
    tx.bind(h('div', 'hm-name', '', this.portraits.lucky), () => tx.tr.t('story.who.lucky'));
    this.bossName = h('div', 'hm-name', '', this.portraits.boss);
    this.panel = h('div', 'story-panel', '', this.root);
    this.name = h('div', 'story-name', '', this.panel);
    this.text = h('div', 'story-text', '', this.panel);
    tx.bind(h('div', 'story-hint', '', this.panel), () => tx.tr.t('bossTalk.hint'));
    tx.tr.onChange(() => this.shown && this.render());
    this.root.addEventListener('click', () => this.advance());
    window.addEventListener('keydown', (e) => {
      if (!this.shown || e.repeat) return;
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        this.advance();
      } else if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.close();
      }
    }, { capture: true });
  }

  private line() {
    return this.shown!.lines[this.index]!;
  }

  private lineText(): string {
    return this.tx.tr.t(this.line().key);
  }

  private advance(): void {
    if (!this.shown) return;
    if (this.typed < this.lineText().length) {
      this.typed = this.lineText().length;
      return;
    }
    this.audio.play('uiClick');
    if (this.index >= this.shown.lines.length - 1) {
      this.close();
      return;
    }
    this.index += 1;
    this.typed = 0;
    this.render();
  }

  private close(): void {
    this.audio.play('uiClick');
    this.session.finishBossTalk();
  }

  private begin(talk: NonNullable<RunSession['bossTalk']>): void {
    this.shown = talk;
    this.index = 0;
    this.typed = 0;
    this.pixels.boss.setWho(talk.boss as BossTalkId);
    this.bossName.textContent = this.tx.tr.t(`enemy.${talk.boss}.name`);
    this.root.classList.remove('enter');
    void this.root.offsetWidth;
    this.root.classList.add('enter');
    this.render();
  }

  private render(): void {
    const line = this.line();
    const lucky = line.who === 'lucky';
    this.name.textContent = lucky ? this.tx.tr.t('story.who.lucky') : this.tx.tr.t(`enemy.${this.shown!.boss}.name`);
    this.bossName.textContent = this.tx.tr.t(`enemy.${this.shown!.boss}.name`);
    // both faces stay on screen; the speaker is lit and leans in, the other one sinks into the dark
    this.pixels.lucky.setLook(0, lucky ? line.mood : 'neutral');
    this.pixels.boss.setLook(0, lucky ? 'sad' : line.mood);
    for (const [key, on] of [['lucky', lucky], ['boss', !lucky]] as const) {
      const el = this.portraits[key];
      el.classList.add('show');
      el.classList.toggle('dim', !on);
      if (on) {
        el.classList.remove('glitch');
        void el.offsetWidth;
        el.classList.add('glitch');
      }
    }
  }

  update(realDt: number): void {
    const talk = this.session.bossTalk;
    this.root.hidden = !talk;
    document.body.classList.toggle('boss-talking', !!talk);
    if (!talk) {
      this.shown = null;
      return;
    }
    if (this.shown !== talk) this.begin(talk);
    const full = this.lineText();
    let talking = false;
    if (this.typed < full.length) {
      const before = Math.floor(this.typed);
      this.typed = Math.min(full.length, this.typed + realDt * CHARS_PER_SECOND);
      if (Math.floor(this.typed / 3) !== Math.floor(before / 3)) this.audio.play('slotTick');
      talking = true;
    }
    const shownText = full.slice(0, Math.floor(this.typed));
    if (this.text.textContent !== shownText) this.text.textContent = shownText;
    const lucky = this.line().who === 'lucky';
    for (const key of ['lucky', 'boss'] as const) {
      const speaking = talking && (key === 'lucky') === lucky;
      this.portraits[key].classList.toggle('talking', speaking);
      this.pixels[key].setTalking(speaking);
      this.pixels[key].update(realDt);
    }
  }
}
