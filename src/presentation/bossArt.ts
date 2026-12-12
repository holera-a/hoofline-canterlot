import type { BossTalkId } from '../domain/content/bossTalk';
import type { Mood } from '../domain/content/story';

/**
 * Close-up busts of the floor bosses after the fight, in the same 420x440 framing as the pony busts
 * (head in the upper middle, muzzle to the right) so PixelPortrait can crop and dither them the same
 * way. Every one of them is badly beaten: a gouged-out eye, gashes, broken parts and a lot of blood.
 * All three designs are original to this game.
 */
export interface BossFrame {
  readonly mood: Mood;
  /** Mouth open (talking). */
  readonly open: boolean;
  /** The one remaining eye is closed. */
  readonly blink: boolean;
}

const OUT = 'stroke="#1c0f06" stroke-width="6" stroke-linejoin="round"';
const INK = 'stroke="#1c0f06" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"';
const BLOOD = '#b0101c';
const BLOOD_DARK = '#5a040c';

/** A streak of blood running down from (x, y): a tapering drip with a drop at the end. */
function drip(x: number, y: number, len: number, w = 9): string {
  return `<path d="M${x - w / 2} ${y} C ${x - w / 2} ${y + len * 0.6}, ${x - 2} ${y + len * 0.8}, ${x} ${y + len} C ${x + 2} ${y + len * 0.8}, ${x + w / 2} ${y + len * 0.6}, ${x + w / 2} ${y}z" fill="${BLOOD}"/><circle cx="${x}" cy="${y + len + 6}" r="${w * 0.45}" fill="${BLOOD}"/>`;
}

/** A splash of blood: a blob with a few flung drops around it. */
function splat(x: number, y: number, r: number, color = BLOOD): string {
  return `<path d="M${x - r} ${y} C ${x - r} ${y - r * 0.9}, ${x + r * 0.8} ${y - r * 1.1}, ${x + r} ${y - r * 0.1} C ${x + r * 1.2} ${y + r * 0.8}, ${x - r * 0.3} ${y + r * 1.1}, ${x - r} ${y}z" fill="${color}"/>
    <circle cx="${x + r * 1.5}" cy="${y - r * 0.6}" r="${r * 0.22}" fill="${color}"/><circle cx="${x - r * 1.4}" cy="${y + r * 0.7}" r="${r * 0.18}" fill="${color}"/><circle cx="${x + r * 0.6}" cy="${y + r * 1.5}" r="${r * 0.15}" fill="${color}"/>`;
}

/** A gouged-out eye: a dark wet socket with torn edges and blood pouring out of it. */
function socket(cx: number, cy: number, rx: number, ry: number): string {
  return `<ellipse cx="${cx}" cy="${cy}" rx="${rx + 6}" ry="${ry + 6}" fill="${BLOOD_DARK}"/>
    <ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#0d0204" ${INK}/>
    <path d="M${cx - rx} ${cy - 4} l8 6 -2 8 M${cx + rx - 4} ${cy - ry / 2} l-8 4 M${cx - 6} ${cy + ry} l4 -8 6 6" stroke="${BLOOD}" stroke-width="4" fill="none"/>
    <ellipse cx="${cx + 4}" cy="${cy + ry * 0.4}" rx="${rx * 0.4}" ry="${ry * 0.25}" fill="${BLOOD}" opacity=".8"/>
    ${drip(cx - 4, cy + ry, 70, 12)}${drip(cx + 10, cy + ry - 4, 44, 8)}`;
}

/** A diagonal gash: dark cut, red rim, little drips. */
function gash(x1: number, y1: number, x2: number, y2: number): string {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  return `<path d="M${x1} ${y1} Q ${mx + 6} ${my - 6} ${x2} ${y2}" stroke="${BLOOD}" stroke-width="12" fill="none" stroke-linecap="round"/>
    <path d="M${x1} ${y1} Q ${mx + 6} ${my - 6} ${x2} ${y2}" stroke="#2a0206" stroke-width="4" fill="none" stroke-linecap="round"/>
    ${drip(mx, my + 4, 26, 6)}`;
}

/** The angry or pained brow over the remaining eye. */
function brow(mood: Mood, x: number, y: number): string {
  const tilt = mood === 'angry' ? 14 : mood === 'sad' ? -14 : mood === 'smirk' ? 6 : mood === 'surprised' ? -6 : 0;
  const lift = mood === 'surprised' ? -10 : 0;
  return `<path d="M${x - 30} ${y + lift - tilt / 2} L ${x + 30} ${y + lift + tilt / 2}" stroke="#1c0f06" stroke-width="10" stroke-linecap="round"/>`;
}

// --------------------------------------------------------------------- Pit Boss
/** A heavy old earth-pony croupier: dealer's visor, bow tie, slicked grey mane, a cigar. */
function pitBoss(f: BossFrame): string {
  const coat = '#9a6a44';
  const shade = '#6a4428';
  return `<svg viewBox="0 0 420 440" aria-hidden="true">
  <defs><linearGradient id="pbC" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${coat}"/><stop offset="1" stop-color="${shade}"/></linearGradient></defs>
  <path d="M206 90 C 120 96 80 180 110 300 L 170 300 C 160 220 180 150 240 130z" fill="#8a8a92" ${OUT}/>
  <path d="M120 440 C 112 330 140 250 190 206 L 300 196 C 320 260 336 360 336 440z" fill="url(#pbC)" ${OUT}/>
  <path d="M150 440 L 200 300 L 310 300 L 330 440z" fill="#1a1420" ${OUT}/>
  <path d="M228 300 L 256 360 L 284 300z" fill="#f4efe2" ${OUT}/>
  <path d="M222 292 L 256 310 L 222 328z M290 292 L 256 310 L 290 328z" fill="#a01822" ${OUT}/><circle cx="256" cy="310" r="8" fill="#5a0a10" ${INK}/>
  ${drip(272, 318, 90, 14)}
  <g>
  <ellipse cx="250" cy="150" rx="98" ry="86" fill="url(#pbC)" ${OUT}/>
  <ellipse cx="340" cy="190" rx="62" ry="48" fill="${coat}" ${OUT}/>
  <ellipse cx="358" cy="176" rx="7" ry="10" fill="#1c0f06" opacity=".7"/>
  <path d="M180 84 L 192 26 L 236 78z" fill="${coat}" ${OUT}/>
  <path d="M206 44 C 240 20 300 40 310 70 C 270 60 230 64 196 80z" fill="#a6a6ae" ${OUT}/>
  ${f.open
    ? `<path d="M300 212 C 320 238 368 238 388 214 C 370 226 326 228 300 212z" fill="#2a0206" ${OUT}/><path d="M318 220 l6 8 6 -8 M352 222 l6 8" stroke="#f4efe2" stroke-width="4"/>`
    : `<path d="M300 214 C 330 ${f.mood === 'smirk' ? 222 : 230} 360 230 388 ${f.mood === 'sad' ? 228 : 216}" fill="none" stroke="#1c0f06" stroke-width="6" stroke-linecap="round"/>`}
  <path d="M370 218 L 412 236" stroke="#5a3a1a" stroke-width="12" stroke-linecap="round"/><circle cx="414" cy="237" r="5" fill="#ff7a2a"/>
  ${drip(334, 228, 60, 10)}
  ${socket(290, 140, 22, 26)}
  ${gash(196, 196, 262, 120)}
  ${gash(318, 166, 360, 200)}
  <ellipse cx="226" cy="150" rx="14" ry="18" fill="#5a2a6a" opacity=".55"/>
  <path d="M150 104 C 200 70 300 72 340 98 L 396 108 C 400 122 380 126 350 120 C 300 106 210 106 150 118z" fill="#2a8a4a" opacity=".85" ${OUT}/>
  <path d="M300 104 l14 22 M330 106 l-6 18" stroke="#1c0f06" stroke-width="4"/>
  <path d="M168 100 C 230 82 300 82 340 98" fill="none" stroke="#e3b341" stroke-width="5"/>
  ${brow(f.mood, 292, 104)}
  ${splat(380, 200, 12, '#d01020')}${splat(214, 126, 10, '#d01020')}
  </g>
</svg>`;
}

// ----------------------------------------------------------------------- Bandit
/** A one-armed bandit come to life: a chrome slot-machine head with one reel left as an eye. */
function bandit(f: BossFrame): string {
  const body = '#7a1a3a';
  return `<svg viewBox="0 0 420 440" aria-hidden="true">
  <defs>
    <linearGradient id="bdC" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e2e6ee"/><stop offset=".5" stop-color="#8a92a2"/><stop offset="1" stop-color="#4a5062"/></linearGradient>
    <linearGradient id="bdR" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${body}"/><stop offset="1" stop-color="#5a0a12"/></linearGradient>
  </defs>
  <path d="M130 440 L 150 280 L 330 280 L 350 440z" fill="url(#bdR)" ${OUT}/>
  <rect x="190" y="320" width="100" height="40" rx="6" fill="#2a2030" ${OUT}/><rect x="222" y="334" width="36" height="8" rx="3" fill="#0a0608"/>
  ${drip(240, 342, 80, 12)}
  <path d="M160 300 L 110 250" stroke="#1c0f06" stroke-width="30" stroke-linecap="round"/><path d="M160 300 L 110 250" stroke="url(#bdC)" stroke-width="20" stroke-linecap="round"/>
  <path d="M98 262 l-14 -8 6 -14 -12 -4 10 -10" stroke="#ffd23f" stroke-width="4" fill="none"/><circle cx="104" cy="246" r="18" fill="${BLOOD}" ${INK}/>
  ${drip(104, 262, 50, 10)}
  <g>
  <rect x="150" y="60" width="240" height="220" rx="40" fill="url(#bdR)" ${OUT}/>
  <rect x="172" y="34" width="196" height="40" rx="16" fill="url(#bdC)" ${OUT}/>
  <path d="M196 54 h20 M232 54 h20 M268 54 h20 M304 54 h20 M340 54 h12" stroke="#ffd23f" stroke-width="8" stroke-linecap="round"/>
  <rect x="180" y="104" width="76" height="92" rx="8" fill="#0a0608" ${OUT}/>
  <path d="M184 112 L 250 190 M200 108 L 214 150 L 186 176 M240 108 L 226 140 L 252 160" stroke="#cfd8ff" stroke-width="3" fill="none" opacity=".8"/>
  ${drip(206, 196, 60, 12)}${drip(236, 196, 34, 8)}
  <rect x="276" y="104" width="86" height="92" rx="8" fill="#f4efe2" ${OUT}/>
  ${f.blink
    ? '<rect x="280" y="108" width="78" height="84" rx="6" fill="#c8c0b0"/><path d="M286 150 h66" stroke="#1c0f06" stroke-width="6"/>'
    : `<circle cx="${f.mood === 'surprised' ? 319 : 322}" cy="150" r="${f.mood === 'angry' ? 22 : 28}" fill="#d01020" ${INK}/><path d="M310 140 q12 -10 24 0" stroke="#ffd0d0" stroke-width="4" fill="none"/><path d="M296 130 l6 -10 6 8" stroke="#3a8a2a" stroke-width="5" fill="none"/>`}
  ${brow(f.mood, 320, 92)}
  ${f.open
    ? '<rect x="226" y="216" width="120" height="40" rx="8" fill="#0a0608" stroke="#1c0f06" stroke-width="6"/><circle cx="262" cy="238" r="9" fill="#e3b341" stroke="#1c0f06" stroke-width="3"/><circle cx="300" cy="244" r="8" fill="#e3b341" stroke="#1c0f06" stroke-width="3"/>'
    : `<rect x="230" y="226" width="112" height="${f.mood === 'sad' ? 12 : 16}" rx="5" fill="#0a0608" stroke="#1c0f06" stroke-width="6"/>`}
  ${drip(332, 256, 70, 10)}
  <path d="M368 120 C 392 140 392 200 370 230" stroke="#2a2030" stroke-width="12" fill="none"/>
  <path d="M370 232 l12 18 -8 4 14 16" stroke="#ffd23f" stroke-width="4" fill="none"/><path d="M362 236 l-6 20 M378 236 l10 10" stroke="#e05a00" stroke-width="3"/>
  ${gash(160, 240, 228, 270)}
  <path d="M150 90 L 200 140 L 176 150 L 210 190" stroke="#1c0f06" stroke-width="4" fill="none"/>
  ${splat(300, 120, 16, '#d01020')}${drip(296, 136, 40, 8)}
  ${splat(214, 54, 18, '#d01020')}${splat(338, 44, 10, '#d01020')}
  ${splat(200, 150, 26, BLOOD_DARK)}${splat(204, 148, 16, '#e01828')}
  <path d="M170 74 L 150 30 M 180 70 L 176 20" stroke="#cfd8ff" stroke-width="4"/><path d="M150 30 l-8 -6 M176 20 l4 -8" stroke="#ffd23f" stroke-width="3"/>
  </g>
</svg>`;
}

// -------------------------------------------------------------------- Hive queen
/** A pale moth-like hive matriarch: feathered antennae, a long chitin face, three amber eyes. */
function hiveQueen(f: BossFrame): string {
  const shell = '#9a90a8';
  const shade = '#4a4058';
  return `<svg viewBox="0 0 420 440" aria-hidden="true">
  <defs><linearGradient id="hqC" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c8c0d4"/><stop offset=".6" stop-color="${shell}"/><stop offset="1" stop-color="${shade}"/></linearGradient></defs>
  <path d="M90 440 C 60 360 90 280 170 250 L 320 240 C 380 290 380 380 360 440z" fill="#e8e0d0" ${OUT}/>
  <path d="M120 440 C 120 380 150 320 200 300 M330 440 C 330 380 310 330 270 300 M170 440 C 180 380 200 340 236 316" stroke="#b8ae9a" stroke-width="6" fill="none"/>
  <path d="M150 440 C 140 340 170 270 210 226 L 300 220 C 314 280 324 360 320 440z" fill="url(#hqC)" ${OUT}/>
  <path d="M170 300 h140 M166 340 h150 M164 380 h156" stroke="${shade}" stroke-width="6"/>
  ${drip(240, 300, 110, 16)}
  <g>
  <path d="M236 70 C 210 10 160 -10 120 0" stroke="#1c0f06" stroke-width="7" fill="none"/>
  <path d="M226 50 l-20 -16 M210 30 l-18 -10 M190 18 l-16 -2 M226 50 l-6 -24 M210 30 l-2 -22 M190 18 l4 -18" stroke="#5a5068" stroke-width="5"/>
  <path d="M272 72 C 300 30 320 24 330 36" stroke="#1c0f06" stroke-width="7" fill="none"/>
  <path d="M330 36 l10 -6 -4 12 12 -2" stroke="${BLOOD}" stroke-width="5" fill="none"/>${drip(334, 40, 30, 7)}
  <path d="M170 160 C 160 80 220 50 280 60 C 340 72 380 130 398 200 C 380 232 320 248 260 240 C 200 232 176 210 170 160z" fill="url(#hqC)" ${OUT}/>
  <path d="M200 110 C 240 90 300 96 340 130 M196 150 C 250 130 320 140 370 180" stroke="${shade}" stroke-width="5" fill="none"/>
  <path d="M230 70 L 270 168 L 250 230" stroke="#1c0f06" stroke-width="5" fill="none"/>
  <path d="M232 74 L 272 168" stroke="#3aff8a" stroke-width="3" opacity=".7"/>
  ${socket(296, 150, 20, 24)}
  <ellipse cx="346" cy="${f.mood === 'surprised' ? 146 : 150}" rx="15" ry="18" fill="#ffb020" ${INK}/><ellipse cx="349" cy="152" rx="6" ry="9" fill="#2a0a00"/>
  ${f.blink ? `<ellipse cx="346" cy="150" rx="17" ry="20" fill="${shell}" ${INK}/>` : ''}
  <ellipse cx="320" cy="108" rx="10" ry="12" fill="#3a1200" ${INK}/><path d="M314 102 l12 12 M326 102 l-12 12" stroke="#ffb020" stroke-width="3"/>${drip(320, 120, 30, 6)}
  ${brow(f.mood, 346, 120)}
  ${f.open
    ? `<path d="M330 216 L 370 200 L 396 214 L 372 246 L 340 240z" fill="#2a0206" ${OUT}/><path d="M346 222 l6 10 M362 214 l4 12" stroke="#e8e0d0" stroke-width="4"/>`
    : `<path d="M330 222 L 372 ${f.mood === 'smirk' ? 208 : 214} L 396 214" fill="none" stroke="#1c0f06" stroke-width="6" stroke-linecap="round"/>`}
  <path d="M380 220 C 410 230 412 260 392 276" stroke="#5a5068" stroke-width="10" fill="none" stroke-linecap="round"/>
  ${drip(368, 238, 64, 10)}
  ${gash(186, 200, 248, 226)}
  ${splat(330, 196, 12, '#d01020')}${splat(222, 100, 9, '#d01020')}
  </g>
</svg>`;
}

const ART: Record<BossTalkId, (f: BossFrame) => string> = { pitBoss, bandit, chrysalis: hiveQueen };

export function bossBust(id: BossTalkId, frame: BossFrame): string {
  return ART[id](frame);
}
