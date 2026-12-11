import type { SymbolId } from '../domain/rules/slotmath';

/** Inline SVG art for the six slot symbols (no image files needed). */
const O = 'stroke="#2a1608" stroke-width="2.2" stroke-linejoin="round"';
const ART: Record<SymbolId, string> = {
  apple: `<defs><radialGradient id="ga" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ff6a62"/><stop offset=".55" stop-color="#d4202c"/><stop offset="1" stop-color="#8c0f1c"/></radialGradient></defs>
    <path d="M32 18c-8-6-22-2-22 16 0 14 9 24 16 24 3 0 4-1 6-1s3 1 6 1c7 0 16-10 16-24 0-18-14-22-22-16z" fill="url(#ga)" ${O}/>
    <path d="M32 18c0-5 1-9 4-12" fill="none" stroke="#5a3514" stroke-width="3.4" stroke-linecap="round"/>
    <path d="M36 14c6-8 16-6 16-6s0 10-12 11z" fill="#4f9a3a" ${O}/><ellipse cx="21" cy="30" rx="4" ry="7" fill="#fff" opacity=".35" transform="rotate(20 21 30)"/>`,
  shoe: `<defs><linearGradient id="gs" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbe48a"/><stop offset=".5" stop-color="#d6a02a"/><stop offset="1" stop-color="#8f5f10"/></linearGradient></defs>
    <path d="M12 56V30C12 14 22 6 32 6s20 8 20 24v26H39V31c0-6-3-10-7-10s-7 4-7 10v25z" fill="url(#gs)" ${O}/>
    <g fill="#3a2208"><circle cx="18.5" cy="48" r="2.2"/><circle cx="18.5" cy="37" r="2.2"/><circle cx="45.5" cy="48" r="2.2"/><circle cx="45.5" cy="37" r="2.2"/></g>
    <path d="M17 28c1-9 7-14 12-15" fill="none" stroke="#fff6c8" stroke-width="3" stroke-linecap="round" opacity=".7"/>`,
  rainbow: `<path d="M5 46a27 27 0 0154 0h-9a18 18 0 00-36 0z" fill="#d4202c" ${O}/><path d="M14 46a18 18 0 0136 0h-8a10 10 0 00-20 0z" fill="#f0b323" ${O}/>
    <path d="M22 46a10 10 0 0120 0h-5a5 5 0 00-10 0z" fill="#2f86b8" ${O}/>
    <path d="M4 54c-3-1-4-6 0-8 1-5 9-6 11-1 4 0 6 5 3 9z" fill="#f4efe2" ${O}/><path d="M46 54c-3-4-1-9 3-9 2-5 10-4 11 1 4 2 3 7-1 8z" fill="#f4efe2" ${O}/>`,
  gem: `<defs><linearGradient id="gg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9ef0ff"/><stop offset=".5" stop-color="#22a9cc"/><stop offset="1" stop-color="#0b5f86"/></linearGradient></defs>
    <path d="M15 9h34l12 17-29 31L3 26z" fill="url(#gg)" ${O}/>
    <path d="M3 26h58M23 9l-6 17 15 31 15-31-6-17M17 26h30" fill="none" stroke="#0a4a68" stroke-width="1.6"/><path d="M20 13l-6 10" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".8"/>`,
  star: `<defs><linearGradient id="gt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe98a"/><stop offset="1" stop-color="#d9981a"/></linearGradient></defs>
    <path d="M32 3l9 19 21 3-15 15 4 21-19-10-19 10 4-21L2 25l21-3z" fill="url(#gt)" ${O}/>
    <path d="M32 11l5 12M32 11l-5 12" stroke="#fff6c8" stroke-width="2.6" stroke-linecap="round" opacity=".8"/>`,
  crown: `<defs><linearGradient id="gc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe58a"/><stop offset="1" stop-color="#c88714"/></linearGradient></defs>
    <path d="M7 50L3 17l16 14 13-22 13 22 16-14-4 33z" fill="url(#gc)" ${O}/><rect x="7" y="50" width="50" height="8" rx="1.5" fill="#b87a12" ${O}/>
    <circle cx="32" cy="8" r="4" fill="#d4202c" ${O}/><circle cx="3" cy="17" r="3" fill="#2f86b8" ${O}/><circle cx="61" cy="17" r="3" fill="#2f86b8" ${O}/>
    <g stroke="#2a1608" stroke-width="1.2"><circle cx="19" cy="54" r="2.2" fill="#d4202c"/><circle cx="32" cy="54" r="2.2" fill="#9ef0ff"/><circle cx="45" cy="54" r="2.2" fill="#4f9a3a"/></g>`,
};

let uid = 0;

/** Each instance gets unique gradient ids (gradients inside a display:none ancestor would otherwise break shared ones). */
export function symbolSvg(id: SymbolId): string {
  const n = ++uid;
  const art = ART[id].replace(/\bg([a-z])\b/g, (_m, c: string) => `g${c}${n}`);
  return `<svg viewBox="0 0 64 64" data-symbol="${id}" aria-hidden="true">${art}</svg>`;
}

export const SYMBOL_NAMES: Record<SymbolId, string> = {
  apple: 'Apple', shoe: 'Horseshoe', rainbow: 'Rainbow', gem: 'Gem', star: 'Star', crown: 'Crown',
};
