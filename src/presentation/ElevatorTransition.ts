import type { AudioPort } from '../application/ports';
import { h } from './dom';
import type { Texts } from './texts';

const CLOSE_MS = 760;
const RIDE_MS = 900;
const OPEN_MS = 900;

type State = 'idle' | 'closing' | 'closed' | 'riding' | 'opening';

/**
 * The golden elevator between the floors and the Cashier's Cage: two brass Art Deco doors slide
 * shut over the screen, the car rides (floor dial sweeps, light bands pass through the seam, the
 * car shakes), the bell rings and the doors part on the next scene. Purely presentation: the
 * session decides WHEN (see `RunSession`, event `elevatorEntered`), this class only animates.
 */
export class ElevatorTransition {
  private readonly root: HTMLElement;
  private readonly label: HTMLElement;
  private state: State = 'idle';
  private timers: number[] = [];

  constructor(parent: HTMLElement, private readonly audio: AudioPort, private readonly tx: Texts) {
    this.root = h('div', 'lift idle', '', parent);
    const door = (side: string): void => {
      const leaf = h('div', `lift-door ${side}`, '', this.root);
      h('div', 'lift-panel top', '', leaf);
      h('div', 'lift-panel mid', '<i></i>', leaf);
      h('div', 'lift-panel low', '', leaf);
    };
    door('l');
    door('r');
    h('div', 'lift-seam', '', this.root);
    h('div', 'lift-bands', '', this.root);
    const dial = h('div', 'lift-dial', '', this.root);
    h('div', 'lift-arc', '<i></i><i></i><i></i><i></i><i></i>', dial);
    h('div', 'lift-needle', '', dial);
    h('div', 'lift-arrow', '&#9650;', dial);
    this.label = h('div', 'lift-label', '', dial);
  }

  get busy(): boolean {
    return this.state !== 'idle';
  }

  /** Doors slide shut (call when the player steps in). */
  close(then?: () => void): void {
    if (this.state === 'closing' || this.state === 'closed') return;
    this.clear();
    this.set('closing');
    this.audio.play('liftDoors');
    this.later(CLOSE_MS, () => {
      this.set('closed');
      then?.();
    });
  }

  /** The car rides to `destination` and the doors open on the new scene. */
  arrive(destination: string): void {
    if (this.state !== 'closed' && this.state !== 'closing') return;
    this.label.textContent = destination;
    const ride = (): void => {
      this.set('riding');
      this.audio.play('liftRide');
      this.later(RIDE_MS, () => {
        this.audio.play('liftDing');
        this.set('opening');
        this.audio.play('liftDoors');
        this.later(OPEN_MS, () => this.set('idle'));
      });
    };
    if (this.state === 'closed') ride();
    else this.later(CLOSE_MS, ride);
  }

  /** Closes, runs `between` while the screen is covered, then rides and opens. */
  cover(destination: string, between: () => void): void {
    this.close(() => {
      between();
      this.arrive(destination);
    });
  }

  private set(state: State): void {
    this.state = state;
    this.root.className = `lift ${state}`;
    this.root.dataset.lang = this.tx.tr.lang;
  }

  private later(ms: number, fn: () => void): void {
    this.timers.push(window.setTimeout(fn, ms));
  }

  private clear(): void {
    for (const t of this.timers) window.clearTimeout(t);
    this.timers = [];
  }
}
