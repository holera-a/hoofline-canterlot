import type { TimeOfDay } from '../domain/content/story';

/** Hand-drawn SVG art for the story scenes: the cottage interior, two character busts and a few props. */

const OUT = 'stroke="#1c0f06" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"';

const SKY: Record<TimeOfDay, [string, string]> = {
  dawn: ['#f6b98a', '#7d6aa8'],
  day: ['#bfe3f5', '#7fb8e0'],
  dusk: ['#f08a5a', '#4a3470'],
  night: ['#1a1d4a', '#0b0b24'],
};

/** The cottage interior. Window colours follow the time of day; the lamp glows more at night. */
export function homeScene(time: TimeOfDay): string {
  const [skyTop, skyBottom] = SKY[time];
  const night = time === 'night';
  const lampGlow = night ? 0.85 : time === 'dusk' ? 0.55 : 0.25;
  const celestial = night
    ? '<circle cx="1150" cy="230" r="34" fill="#f4efd8"/><circle cx="1136" cy="220" r="30" fill="#1a1d4a"/>' +
      [[1030, 190], [1210, 170], [1090, 300], [1250, 280], [980, 280]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="#fff"/>`).join('')
    : time === 'day'
      ? '<circle cx="1170" cy="210" r="42" fill="#fff1a8"/>'
      : `<circle cx="1120" cy="${time === 'dawn' ? 330 : 310}" r="56" fill="${time === 'dawn' ? '#ffe3a0' : '#ffb36b'}"/>`;
  return `<svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
    <linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${skyTop}"/><stop offset="1" stop-color="${skyBottom}"/></linearGradient>
    <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a2a22"/><stop offset="1" stop-color="#2e1a16"/></linearGradient>
    <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a3a22"/><stop offset="1" stop-color="#2a1a10"/></linearGradient>
    <radialGradient id="lamp" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffd58a" stop-opacity="${lampGlow}"/><stop offset="1" stop-color="#ffd58a" stop-opacity="0"/></radialGradient>
    <radialGradient id="fire" cx=".5" cy=".7" r=".6"><stop offset="0" stop-color="#ffd05a" stop-opacity=".8"/><stop offset="1" stop-color="#ff6a2a" stop-opacity="0"/></radialGradient>
    <clipPath id="win"><rect x="880" y="130" width="400" height="380" rx="6"/></clipPath>
  </defs>
  <rect width="1600" height="900" fill="url(#wall)"/>
  <g opacity=".25" fill="#c9a24a">${Array.from({ length: 16 }, (_, i) => `<rect x="${i * 100 + 46}" y="0" width="6" height="640"/>`).join('')}</g>
  <rect y="640" width="1600" height="260" fill="url(#floor)"/>
  <g stroke="#1c0f06" stroke-opacity=".5" stroke-width="3">${Array.from({ length: 12 }, (_, i) => `<line x1="${i * 150 - 40}" y1="640" x2="${i * 190 - 300}" y2="900"/>`).join('')}</g>
  <rect y="628" width="1600" height="16" fill="#c9a24a" opacity=".55"/>

  <!-- window with the sky of the hour -->
  <rect x="868" y="118" width="424" height="404" rx="10" fill="#2a1710" ${OUT}/>
  <g clip-path="url(#win)">
    <rect x="880" y="130" width="400" height="380" fill="url(#sk)"/>
    ${celestial}
    <path d="M880 470 L960 392 L1030 452 L1110 372 L1200 460 L1280 410 V510 H880z" fill="${night ? '#0a0a1c' : '#3d3358'}" opacity=".85"/>
    <path d="M880 500 L950 440 L1010 490 L1090 430 L1160 490 L1280 440 V510 H880z" fill="${night ? '#05050f' : '#2a2142'}"/>
  </g>
  <rect x="880" y="130" width="400" height="380" rx="6" fill="none" ${OUT}/>
  <path d="M1080 130V510M880 320H1280" ${OUT} fill="none"/>
  <path d="M846 112 Q900 140 930 300 L846 300z" fill="#7a1424" ${OUT}/><path d="M1314 112 Q1260 140 1230 300 L1314 300z" fill="#7a1424" ${OUT}/>

  <!-- shelf with the empty jar and a framed photo -->
  <rect x="120" y="250" width="520" height="22" fill="#6a4020" ${OUT}/>
  <path d="M170 250 v-130 h-14 v130" fill="none"/>
  <g>
    <path d="M210 250 v-120 q0 -22 22 -22 h46 q22 0 22 22 v120z" fill="#bfe3f2" fill-opacity=".45" ${OUT}/>
    <rect x="222" y="94" width="66" height="16" rx="4" fill="#c9a24a" ${OUT}/>
    <circle cx="256" cy="190" r="26" fill="#f4efe2" ${OUT}/>
    <path d="M256 168 l7 14 16 2 -12 11 3 16 -14 -8 -14 8 3 -16 -12 -11 16 -2z" fill="#e3b341" stroke="#1c0f06" stroke-width="3"/>
  </g>
  <g transform="translate(400 130)">
    <rect width="150" height="120" fill="#e8d8b0" ${OUT}/>
    <rect x="12" y="12" width="126" height="96" fill="#7a5a8a"/>
    <circle cx="52" cy="72" r="20" fill="#d9a0c8"/><circle cx="100" cy="82" r="14" fill="#f4d6a0"/>
    <path d="M10 108 Q75 60 140 108z" fill="#4a3a60"/>
  </g>

  <!-- fireplace -->
  <g transform="translate(160 330)">
    <rect width="320" height="310" fill="#3a2a22" ${OUT}/>
    <rect x="30" y="70" width="260" height="240" fill="#120a08" ${OUT}/>
    <ellipse cx="160" cy="260" rx="150" ry="100" fill="url(#fire)"/>
    <g class="flame"><path d="M130 300 q-34 -70 20 -130 q10 40 40 60 q30 -40 -4 -90 q70 50 36 160z" fill="#ff8a2a" ${OUT}/><path d="M156 300 q-18 -40 8 -76 q22 30 20 76z" fill="#ffd45a"/></g>
    <rect x="-20" y="-16" width="360" height="30" fill="#6a4020" ${OUT}/>
  </g>

  <!-- table and lamp -->
  <g transform="translate(1000 650)">
    <rect width="420" height="26" rx="4" fill="#7a4a24" ${OUT}/>
    <rect x="34" y="26" width="26" height="190" fill="#5a3418" ${OUT}/><rect x="360" y="26" width="26" height="190" fill="#5a3418" ${OUT}/>
    <ellipse cx="150" cy="-4" rx="120" ry="14" fill="#f4efe2" opacity=".0"/>
    <g transform="translate(250 -118)"><circle cx="0" cy="40" r="170" fill="url(#lamp)"/><path d="M-30 108 h60 v18 h-60z" fill="#c9a24a" ${OUT}/><path d="M-6 108 v-60" ${OUT} fill="none"/><path d="M-52 52 l16 -52 h72 l16 52z" fill="#f2d49a" ${OUT}/></g>
    <g transform="translate(60 -40)"><path d="M0 40 q0 -30 30 -30 h50 q30 0 30 30z" fill="#f4efe2" ${OUT}/><path d="M18 26 h84" stroke="#a0a0a0" stroke-width="3"/></g>
  </g>
  <rect width="1600" height="900" fill="${night ? '#05061a' : '#1a0c20'}" opacity="${night ? 0.28 : time === 'day' ? 0.04 : 0.14}"/>
</svg>`;
}

interface BustOptions {
  readonly coat: string;
  readonly coatShade: string;
  readonly mane: readonly string[];
  readonly eye: string;
  readonly horn?: boolean;
  readonly wing?: boolean;
  readonly cap?: boolean;
  readonly hat?: boolean;
}

const LUCKY: BustOptions = {
  coat: '#a66fc0', coatShade: '#7d4a98', mane: ['#d4202c', '#f0b323', '#4f9a3a', '#2f86b8', '#7a3fb8'], eye: '#3fb8d4', horn: true, hat: true,
};
const PARCEL: BustOptions = {
  coat: '#efe0b8', coatShade: '#cdb888', mane: ['#9aa0a8', '#c8ccd2'], eye: '#d9a62a', wing: true, cap: true,
};

/** A chest-up pony facing right. Mirror it with CSS for the character on the right of the scene. */
export function ponyBust(who: 'lucky' | 'parcel'): string {
  const o = who === 'lucky' ? LUCKY : PARCEL;
  const id = who === 'lucky' ? 'L' : 'P';
  const manes = o.mane
    .map((c, i) => ({ c, i }))
    .reverse() // outermost stripe first, so every colour of the mane stays visible
    .map(({ c, i }) => `<path d="M${215 - i * 12} ${96 + i * 8} C ${90 - i * 14} ${120 + i * 14}, ${40 - i * 8} ${250 + i * 26}, ${96 - i * 6} ${420} L ${150 - i * 4} 420 C ${120} ${300}, ${150} ${200}, ${240 - i * 6} ${150 + i * 6}z" fill="${c}" ${OUT}/>`)
    .join('');
  return `<svg viewBox="0 0 420 440" aria-hidden="true">
  <defs><linearGradient id="c${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${o.coat}"/><stop offset="1" stop-color="${o.coatShade}"/></linearGradient></defs>
  ${o.wing ? `<g transform="translate(40 120) rotate(-8)"><path d="M0 120 C -40 40 20 -30 110 10 C 90 20 80 40 96 56 C 78 58 70 74 84 92 C 60 96 54 110 66 130z" fill="#f8f0d8" ${OUT}/><path d="M30 100 C 20 70 40 40 70 30" fill="none" stroke="#cdb888" stroke-width="4"/></g>` : ''}
  ${manes}
  <path d="M130 440 C 120 330 150 250 196 206 L 296 196 C 312 260 330 360 330 440z" fill="url(#c${id})" ${OUT}/>
  ${o.cap ? '<path d="M150 440 L 210 330 L 320 330 L 330 440z" fill="#2f5aa8" opacity="0"/><path d="M170 440 L 330 300 L 346 330 L 220 440z" fill="#8a5a2a" stroke="#1c0f06" stroke-width="5" stroke-linejoin="round"/><rect x="262" y="352" width="58" height="42" rx="3" fill="#f4efe2" transform="rotate(-18 291 373)" stroke="#1c0f06" stroke-width="4"/><path d="M270 362 l22 16 22 -16" fill="none" stroke="#1c0f06" stroke-width="3" transform="rotate(-18 291 373)"/>' : ''}
  <ellipse cx="250" cy="150" rx="94" ry="82" fill="url(#c${id})" ${OUT}/>
  <ellipse cx="338" cy="188" rx="58" ry="44" fill="${o.coat}" ${OUT}/>
  <ellipse cx="352" cy="176" rx="6" ry="9" fill="#1c0f06" opacity=".6"/>
  <path d="M322 214 q22 12 44 -2" fill="none" stroke="#1c0f06" stroke-width="4" stroke-linecap="round"/>
  <path d="M176 86 L 196 22 L 238 78z" fill="${o.coat}" ${OUT}/><path d="M192 78 L 200 44 L 222 76z" fill="#e8a0b8" opacity=".7"/>
  ${o.horn ? '<path d="M238 70 L 290 -26 L 270 80z" fill="#f4efe2" stroke="#1c0f06" stroke-width="5" stroke-linejoin="round"/><path d="M252 52 l22 -10 M258 34 l20 -8 M266 16 l16 -6" stroke="#d0a8e0" stroke-width="4"/>' : ''}
  <ellipse cx="288" cy="138" rx="24" ry="30" fill="#fff" ${OUT}/>
  <ellipse cx="294" cy="142" rx="15" ry="20" fill="${o.eye}"/><ellipse cx="297" cy="144" rx="8" ry="12" fill="#1c0f06"/><circle cx="301" cy="134" r="5" fill="#fff"/>
  <path d="M262 108 q24 -14 44 4" fill="none" stroke="#1c0f06" stroke-width="6" stroke-linecap="round"/>
  <ellipse cx="270" cy="196" rx="20" ry="11" fill="#f08aa8" opacity=".4"/>
  ${o.hat ? '<path d="M150 112 C 160 40, 270 20, 316 92 C 270 80, 200 90, 150 112z" fill="#2a1d4a" stroke="#1c0f06" stroke-width="5" stroke-linejoin="round"/><path d="M168 98 C 220 72, 270 70, 306 88" fill="none" stroke="#c9a24a" stroke-width="6"/>' : ''}
  ${o.cap ? '<path d="M164 112 C 170 42, 270 28, 318 98 L 346 104 C 348 112 332 118 316 112 C 270 100 210 104 164 112z" fill="#2f5aa8" stroke="#1c0f06" stroke-width="5" stroke-linejoin="round"/><circle cx="246" cy="62" r="13" fill="#e3b341" stroke="#1c0f06" stroke-width="4"/><path d="M246 54 v16 M238 62 h16" stroke="#1c0f06" stroke-width="3"/>' : ''}
</svg>`;
}

export const GIFT_ICONS = {
  blueprint: `<svg viewBox="0 0 160 110" aria-hidden="true">
    <rect x="12" y="14" width="136" height="82" rx="4" fill="#1d4a7a" stroke="#1c0f06" stroke-width="4"/>
    <g stroke="#8fd0ff" stroke-width="2" fill="none" opacity=".9"><path d="M26 28h50v26h34v28M26 54h26M76 54v28M110 28h24v20"/><rect x="40" y="62" width="22" height="20"/><circle cx="124" cy="74" r="7"/></g>
    <circle cx="132" cy="34" r="7" fill="none" stroke="#7dff9a" stroke-width="3"/>
    <rect x="4" y="8" width="14" height="94" rx="7" fill="#e8d8b0" stroke="#1c0f06" stroke-width="4"/>
  </svg>`,
};

export const TICKET_ICON = `<svg viewBox="0 0 120 60" aria-hidden="true"><path d="M6 10h108v14a8 8 0 000 12v14H6V36a8 8 0 000-12z" fill="#e8d8b0" stroke="#1c0f06" stroke-width="3.5"/><path d="M84 12v36" stroke="#1c0f06" stroke-width="2.5" stroke-dasharray="3 4"/><path d="M20 30h50M20 22h30M20 38h38" stroke="#7a1424" stroke-width="3" stroke-linecap="round"/></svg>`;
