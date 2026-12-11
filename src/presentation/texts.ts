import type { Translator } from '../application/ports';

/**
 * Static labels that must follow the language switch. `bind` renders an element now and again
 * after every language change; per-frame texts simply call `tr.t()` when they are refreshed.
 */
export class Texts {
  private readonly bound: Array<{ el: HTMLElement; render: () => string }> = [];

  constructor(readonly tr: Translator) {
    tr.onChange(() => this.refresh());
  }

  bind<T extends HTMLElement>(el: T, render: () => string): T {
    this.bound.push({ el, render });
    el.innerHTML = render();
    return el;
  }

  private refresh(): void {
    for (const b of this.bound) b.el.innerHTML = b.render();
  }
}
