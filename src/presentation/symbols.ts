import type { SymbolId } from '../domain/rules/slotmath';

/** Inline SVG art for the six slot symbols (no image files needed). */
const ART: Record<SymbolId, string> = {
  apple: `<circle cx="32" cy="38" r="20" fill="#ff3b4e"/><circle cx="25" cy="31" r="6" fill="#ff8a96" opacity=".7"/>
    <rect x="30" y="10" width="4" height="12" rx="2" fill="#7a4a1a"/><path d="M34 14c8-8 16-4 16-4s-2 10-16 8z" fill="#4dd05a"/>`,
  shoe: `<path d="M14 54V30C14 15 24 8 32 8s18 7 18 22v24H38V30c0-6-3-9-6-9s-6 3-6 9v24z" fill="#ffd23f" stroke="#b8860b" stroke-width="2"/>
    <circle cx="20" cy="46" r="2" fill="#7a5a00"/><circle cx="20" cy="36" r="2" fill="#7a5a00"/><circle cx="44" cy="46" r="2" fill="#7a5a00"/><circle cx="44" cy="36" r="2" fill="#7a5a00"/>`,
  rainbow: `<path d="M6 48a26 26 0 0152 0h-8a18 18 0 00-36 0z" fill="#ff3b4e"/><path d="M14 48a18 18 0 0136 0h-7a11 11 0 00-22 0z" fill="#ffe14d"/>
    <path d="M21 48a11 11 0 0122 0h-6a5 5 0 00-10 0z" fill="#19c3ff"/><ellipse cx="9" cy="52" rx="9" ry="5" fill="#fff"/><ellipse cx="55" cy="52" rx="9" ry="5" fill="#fff"/>`,
  gem: `<path d="M16 10h32l12 16-28 30L4 26z" fill="#37e6ff"/><path d="M16 10l10 16h12l10-16" fill="none" stroke="#fff" stroke-width="2" opacity=".8"/>
    <path d="M4 26h56M26 26l6 30 6-30" fill="none" stroke="#0b8fb0" stroke-width="2"/><path d="M20 14l-5 10" stroke="#fff" stroke-width="3" opacity=".7"/>`,
  star: `<path d="M32 4l8.5 18.5L61 25l-15 14 4 20-18-10-18 10 4-20L3 25l20.5-2.5z" fill="#ffe14d" stroke="#e0a800" stroke-width="2" stroke-linejoin="round"/>
    <path d="M32 14l4 10" stroke="#fff" stroke-width="3" opacity=".7"/>`,
  crown: `<path d="M8 50L4 18l16 14 12-22 12 22 16-14-4 32z" fill="#ffd23f" stroke="#b8860b" stroke-width="2" stroke-linejoin="round"/>
    <rect x="8" y="50" width="48" height="8" rx="2" fill="#e0a800"/><circle cx="32" cy="10" r="4" fill="#ff3b4e"/><circle cx="4" cy="18" r="3" fill="#19c3ff"/><circle cx="60" cy="18" r="3" fill="#19c3ff"/>
    <circle cx="20" cy="54" r="2.5" fill="#ff3b4e"/><circle cx="32" cy="54" r="2.5" fill="#37e6ff"/><circle cx="44" cy="54" r="2.5" fill="#4dd05a"/>`,
};

export function symbolSvg(id: SymbolId): string {
  return `<svg viewBox="0 0 64 64" aria-hidden="true">${ART[id]}</svg>`;
}

export const SYMBOL_NAMES: Record<SymbolId, string> = {
  apple: 'Apple', shoe: 'Horseshoe', rainbow: 'Rainbow', gem: 'Gem', star: 'Star', crown: 'Crown',
};
