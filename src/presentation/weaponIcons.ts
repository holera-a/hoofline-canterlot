import type { WeaponId } from '../domain/content/weapons';

/** Hand-drawn SVG icons for the five weapons (no image files; each is 96x40 and reads at small sizes). */
const O = 'stroke="#1c0f06" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"';

const ART: Record<WeaponId, string> = {
  // a spiralled unicorn horn throwing a spark
  horn: `<path d="M8 30L58 18 8 8z" fill="#f5efe0" ${O}/>
    <path d="M14 26l6-14M24 24l5-12M34 22l4-10M43 20l3-8" stroke="#19c4d4" stroke-width="3" fill="none" stroke-linecap="round"/>
    <circle cx="70" cy="17" r="7" fill="#19f3ff" ${O}/><circle cx="68" cy="15" r="2.4" fill="#fff"/>
    <path d="M70 4v6M70 24v6M57 17h6M77 17h6" stroke="#19f3ff" stroke-width="3" stroke-linecap="round"/>`,
  // double-barrelled scattergun with a red apple on the stock
  shotgun: `<rect x="6" y="12" width="66" height="7" rx="3" fill="#6d747e" ${O}/><rect x="6" y="20" width="66" height="7" rx="3" fill="#59606a" ${O}/>
    <path d="M66 10h8v19h-8z" fill="#2c2f36" ${O}/><path d="M72 22l16 6-3 9-18-3z" fill="#8a4f24" ${O}/>
    <circle cx="82" cy="31" r="5" fill="#d4202c" ${O}/><path d="M82 26c0-3 2-4 3-5" stroke="#4f9a3a" stroke-width="2.4" fill="none"/>
    <g fill="#ff5a36"><circle cx="2" cy="12" r="1.8"/><circle cx="2" cy="19" r="1.8"/><circle cx="2" cy="26" r="1.8"/></g>`,
  // a stubby rainbow-striped submachine gun with a long magazine
  smg: `<rect x="10" y="10" width="62" height="12" rx="3" fill="#3d4350" ${O}/>
    <rect x="14" y="13" width="54" height="2.4" fill="#e63946"/><rect x="14" y="16" width="54" height="2.4" fill="#f4b223"/><rect x="14" y="19" width="54" height="2.4" fill="#2f86b8"/>
    <rect x="2" y="12" width="12" height="8" rx="2" fill="#6d747e" ${O}/>
    <path d="M46 22h12l-2 17H44z" fill="#2c2f36" ${O}/><path d="M72 12l12 2v8l-12 2z" fill="#2c2f36" ${O}/>
    <path d="M26 22l-4 12h8l2-12z" fill="#2c2f36" ${O}/>`,
  // the party cannon: striped barrel on a wheel, confetti out of the muzzle
  cannon: `<path d="M12 10l42-4 8 24-42 4z" fill="#ff6ad5" ${O}/><path d="M22 9l5 24M36 8l5 24" stroke="#fff3a8" stroke-width="3.4"/>
    <ellipse cx="62" cy="18" rx="5" ry="13" fill="#b13a97" ${O}/><circle cx="26" cy="32" r="8" fill="#8a4f24" ${O}/><circle cx="26" cy="32" r="2.6" fill="#e8c872"/>
    <g stroke="none"><circle cx="76" cy="9" r="2.6" fill="#ffd23f"/><circle cx="84" cy="18" r="2.4" fill="#19f3ff"/><circle cx="76" cy="26" r="2.4" fill="#7dff6b"/><circle cx="90" cy="10" r="2" fill="#ff5a36"/><circle cx="90" cy="26" r="2" fill="#ffffff"/></g>`,
  // a horseshoe, with a ricochet trail bouncing off a wall
  shoe: `<path d="M36 36V16C36 6 42 2 48 2s12 4 12 14v20H52V17c0-3-1.5-5-4-5s-4 2-4 5v19z" fill="#e3b341" ${O}/>
    <g fill="#3a2208"><circle cx="40" cy="30" r="1.8"/><circle cx="40" cy="22" r="1.8"/><circle cx="56" cy="30" r="1.8"/><circle cx="56" cy="22" r="1.8"/></g>
    <path d="M2 36l16-16 10 8" stroke="#ffd23f" stroke-width="2.6" fill="none" stroke-dasharray="1 5" stroke-linecap="round"/>
    <path d="M70 6l16 0M70 14l16 0" stroke="#ffd23f" stroke-width="2.6" stroke-linecap="round" opacity=".6"/>`,
};

export function weaponIcon(id: WeaponId): string {
  return `<svg viewBox="0 0 96 40" aria-hidden="true">${ART[id]}</svg>`;
}

/** One-word handling tag shown under the icon so the difference between weapons is obvious. */
export const WEAPON_TAGS: Record<WeaponId, string> = {
  horn: 'PRECISE', shotgun: 'CLOSE RANGE', smg: 'RAPID FIRE', cannon: 'EXPLOSIVE', shoe: 'RICOCHET',
};

export const LOCK_ICON = '<svg viewBox="0 0 96 40" aria-hidden="true"><rect x="36" y="16" width="24" height="18" rx="3" fill="#3a3028" stroke="#1c0f06" stroke-width="2.4"/><path d="M41 16v-5a7 7 0 0114 0v5" fill="none" stroke="#6b5a40" stroke-width="3.4"/><circle cx="48" cy="25" r="2.4" fill="#0d0a09"/></svg>';
