import type { InputPort, InputState } from '../../application/ports';

/**
 * Adapter: turns keyboard / mouse events into one InputState per frame.
 * "Held" inputs (movement, fire) are level-triggered, "pressed" inputs (dash,
 * weapon keys, pause...) are edge-triggered: true for exactly one poll().
 */
export class BrowserInput implements InputPort {
  private readonly held = new Set<string>();
  private readonly pressed = new Set<string>();
  private mouseLeft = false;
  private mouseRightPressed = false;
  private ndcX = 0;
  private ndcY = 0;
  private wheel = 0;

  constructor(private readonly element: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (/^F[1-4]$/.test(e.code) || e.code === 'Space' || e.code.startsWith('Arrow') || e.code === 'Tab') e.preventDefault();
      this.held.add(e.code);
      this.pressed.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.held.delete(e.code));
    window.addEventListener('blur', () => {
      this.held.clear();
      this.mouseLeft = false;
    });
    element.addEventListener('mousemove', (e) => this.track(e));
    element.addEventListener('mousedown', (e) => {
      this.track(e);
      if (e.button === 0) this.mouseLeft = true;
      if (e.button === 2) this.mouseRightPressed = true;
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseLeft = false;
    });
    element.addEventListener('contextmenu', (e) => e.preventDefault());
    element.addEventListener(
      'wheel',
      (e) => {
        this.wheel += Math.sign(e.deltaY);
        e.preventDefault();
      },
      { passive: false },
    );
  }

  private track(e: MouseEvent): void {
    const r = this.element.getBoundingClientRect();
    this.ndcX = ((e.clientX - r.left) / r.width) * 2 - 1;
    this.ndcY = -(((e.clientY - r.top) / r.height) * 2 - 1);
  }

  private down(...codes: string[]): boolean {
    return codes.some((c) => this.held.has(c));
  }

  private tap(...codes: string[]): boolean {
    return codes.some((c) => this.pressed.has(c));
  }

  poll(): InputState {
    let weaponSlot: number | null = null;
    for (let i = 1; i <= 5; i++) if (this.tap(`Digit${i}`, `Numpad${i}`)) weaponSlot = i - 1;

    const cheatKeys: Record<string, string> = { F1: 'god', F2: 'weapons', F3: 'skip', F4: 'bits' };
    let cheat: string | null = null;
    for (const [code, name] of Object.entries(cheatKeys)) if (this.tap(code)) cheat = name;
    if (this.tap('F4') && this.down('ShiftLeft')) cheat = 'heal';

    const state: InputState = {
      moveX: (this.down('KeyD', 'ArrowRight') ? 1 : 0) - (this.down('KeyA', 'ArrowLeft') ? 1 : 0),
      moveZ: (this.down('KeyS', 'ArrowDown') ? 1 : 0) - (this.down('KeyW', 'ArrowUp') ? 1 : 0),
      pointerNdcX: this.ndcX,
      pointerNdcY: this.ndcY,
      aimWorld: null,
      fire: this.mouseLeft,
      dash: this.tap('Space', 'ShiftLeft', 'ShiftRight'),
      kick: this.mouseRightPressed || this.tap('KeyE'),
      weaponSlot,
      weaponCycle: Math.sign(this.wheel),
      swapWeapon: this.tap('KeyQ'),
      restart: this.tap('KeyR'),
      pause: this.tap('KeyP', 'Escape'),
      mute: this.tap('KeyM'),
      map: this.tap('Tab'),
      confirm: this.tap('Enter'),
      cheat,
    };
    this.pressed.clear();
    this.mouseRightPressed = false;
    this.wheel = 0;
    return state;
  }
}
