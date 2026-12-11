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

export const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;
