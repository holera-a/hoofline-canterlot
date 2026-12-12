/** Tiny DOM helpers for the presentation layer. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K, className = '', html = '', parent?: HTMLElement,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (html) node.innerHTML = html;
  parent?.appendChild(node);
  return node;
}

export function show(node: HTMLElement, visible: boolean): void {
  if (node.hidden === !visible) return;
  node.hidden = !visible;
}

export function setText(node: HTMLElement, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}

const lastHtml = new WeakMap<HTMLElement, string>();

/**
 * Sets innerHTML only when it really changed. Per-frame `innerHTML = same string` rebuilds the children,
 * and a button whose child was pressed (mousedown) and then replaced before mouseup never gets its `click`:
 * that was the "buttons sometimes do not react to the mouse" bug.
 */
export function setHtml(node: HTMLElement, html: string): void {
  if (lastHtml.get(node) === html) return;
  lastHtml.set(node, html);
  node.innerHTML = html;
}

export const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;
