import type { Mood, TimeOfDay } from '../domain/content/story';

/** Hand-drawn SVG art for the story scenes: layered locations, two expressive character busts and a few props. */

const OUT = 'stroke="#1c0f06" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"';

/**
 * Layered scenes for the story: every scene is three SVG layers (back, mid, front) that the
 * StoryView moves at different depths with the mouse (parallax). Little things are alive:
 * rain and lightning, dust in a sunbeam, fireflies, birds, steam, a flickering lamp, a fire,
 * and on the train the landscape rushes past in three speeds.
 */
export interface SceneLayers {
  readonly back: string;
  readonly mid: string;
  readonly front: string;
}

const SKY: Record<TimeOfDay, [string, string]> = {
  dawn: ['#f6b98a', '#7d6aa8'],
  day: ['#bfe3f5', '#7fb8e0'],
  dusk: ['#f08a5a', '#4a3470'],
  night: ['#1a1d4a', '#0b0b24'],
};

const svg = (body: string, cls = ''): string =>
  `<svg class="${cls}" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${body}</svg>`;

const stars = (n: number, w: number, h: number, seed: number, x0 = 0, y0 = 0): string => {
  let out = '';
  let r = seed;
  const rnd = (): number => ((r = (r * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < n; i++) out += `<circle class="twinkle" style="--d:${(rnd() * 3).toFixed(2)}s" cx="${(x0 + rnd() * w).toFixed(0)}" cy="${(y0 + rnd() * h).toFixed(0)}" r="${(1 + rnd() * 2).toFixed(1)}" fill="#fff"/>`;
  return out;
};

/** Weather and life inside the window, by time of day. */
function windowLife(time: TimeOfDay): string {
  if (time === 'night') {
    // rain streaks in two speeds and a lightning flash now and then
    let rain = '';
    for (let i = 0; i < 46; i++) {
      const x = 870 + ((i * 37) % 430);
      const y = 100 + ((i * 53) % 420);
      rain += `<path d="M${x} ${y} l-10 34" />`;
    }
    return `<g class="rain" stroke="#9fb8ff" stroke-width="2.4" stroke-linecap="round" opacity=".7">${rain}</g>
      <g class="rain slow" stroke="#9fb8ff" stroke-width="1.6" stroke-linecap="round" opacity=".4" transform="translate(18 -60)">${rain}</g>
      <rect class="lightning" x="880" y="130" width="400" height="380" fill="#e8eeff"/>`;
  }
  if (time === 'dusk') {
    let flies = '';
    for (let i = 0; i < 9; i++) flies += `<circle class="firefly" style="--d:${(i * 0.7).toFixed(1)}s" cx="${920 + ((i * 47) % 330)}" cy="${380 + ((i * 29) % 110)}" r="4" fill="#fff6a0"/>`;
    return flies;
  }
  if (time === 'day') {
    return `<g class="birds" fill="none" stroke="#2a2a3a" stroke-width="3" stroke-linecap="round">
      <path d="M900 220 q10 -10 20 0 q10 -10 20 0"/><path d="M960 250 q8 -8 16 0 q8 -8 16 0"/><path d="M930 280 q7 -7 14 0 q7 -7 14 0"/></g>
      <g class="cloud" fill="#fff" opacity=".85"><ellipse cx="1000" cy="200" rx="70" ry="22"/><ellipse cx="1040" cy="186" rx="44" ry="26"/></g>`;
  }
  return ''; // dawn: the sunbeam with dust is drawn in the room itself
}

/** The cottage: back = wall and window, mid = shelf and fireplace, front = table, lamp and tea. */
export function homeLayers(time: TimeOfDay, epilogue = false): SceneLayers {
  const [skyTop, skyBottom] = SKY[time];
  const night = time === 'night';
  const lampGlow = night ? 0.85 : time === 'dusk' ? 0.55 : 0.25;
  const celestial = night
    ? `<circle cx="1150" cy="230" r="34" fill="#f4efd8"/><circle cx="1136" cy="220" r="30" fill="${skyTop}"/>${stars(14, 380, 200, 7, 890, 140)}`
    : time === 'day'
      ? '<circle class="sun" cx="1170" cy="210" r="42" fill="#fff1a8"/>'
      : `<circle class="sun" cx="1120" cy="${time === 'dawn' ? 330 : 310}" r="56" fill="${time === 'dawn' ? '#ffe3a0' : '#ffb36b'}"/>`;
  const back = svg(`
  <defs>
    <linearGradient id="hsk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${skyTop}"/><stop offset="1" stop-color="${skyBottom}"/></linearGradient>
    <linearGradient id="hwall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a2a22"/><stop offset="1" stop-color="#2e1a16"/></linearGradient>
    <linearGradient id="hfloor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a3a22"/><stop offset="1" stop-color="#2a1a10"/></linearGradient>
    <clipPath id="hwin"><rect x="880" y="130" width="400" height="380" rx="6"/></clipPath>
  </defs>
  <rect width="1600" height="900" fill="url(#hwall)"/>
  <g opacity=".25" fill="#c9a24a">${Array.from({ length: 16 }, (_, i) => `<rect x="${i * 100 + 46}" y="0" width="6" height="640"/>`).join('')}</g>
  <rect y="640" width="1600" height="260" fill="url(#hfloor)"/>
  <g stroke="#1c0f06" stroke-opacity=".5" stroke-width="3">${Array.from({ length: 12 }, (_, i) => `<line x1="${i * 150 - 40}" y1="640" x2="${i * 190 - 300}" y2="900"/>`).join('')}</g>
  <rect y="628" width="1600" height="16" fill="#c9a24a" opacity=".55"/>
  <rect x="868" y="118" width="424" height="404" rx="10" fill="#2a1710" ${OUT}/>
  <g clip-path="url(#hwin)">
    <rect x="880" y="130" width="400" height="380" fill="url(#hsk)"/>
    ${celestial}
    <path d="M880 470 L960 392 L1030 452 L1110 372 L1200 460 L1280 410 V510 H880z" fill="${night ? '#0a0a1c' : '#3d3358'}" opacity=".85"/>
    <path d="M880 500 L950 440 L1010 490 L1090 430 L1160 490 L1280 440 V510 H880z" fill="${night ? '#05050f' : '#2a2142'}"/>
    <g fill="${night ? '#ffd36b' : '#f4d6a0'}" opacity="${night ? 0.9 : 0.4}"><rect x="1000" y="470" width="6" height="8"/><rect x="1150" y="455" width="6" height="8"/><rect x="1220" y="470" width="6" height="8"/></g>
    ${windowLife(time)}
  </g>
  <rect x="880" y="130" width="400" height="380" rx="6" fill="none" ${OUT}/>
  <path d="M1080 130V510M880 320H1280" ${OUT} fill="none"/>
  <path class="curtain" d="M846 112 Q900 140 930 300 L846 300z" fill="#7a1424" ${OUT}/><path class="curtain r" d="M1314 112 Q1260 140 1230 300 L1314 300z" fill="#7a1424" ${OUT}/>
  <!-- the front door on the right wall: the hero comes home through it, then the mail pony knocks -->
  <rect x="1366" y="246" width="208" height="398" fill="#1a0f08" ${OUT}/>
  <rect class="doorlight" x="1372" y="252" width="196" height="390" fill="${night ? '#2a3a6a' : '#ffe3a0'}"/>
  <g class="door">
    <rect x="1372" y="252" width="196" height="390" fill="#6a3a1c" ${OUT}/>
    <rect x="1392" y="276" width="156" height="150" rx="6" fill="#5a2e14" ${OUT}/>
    <rect x="1392" y="448" width="156" height="170" rx="6" fill="#5a2e14" ${OUT}/>
    <circle cx="1400" cy="452" r="10" fill="#c9a24a" ${OUT}/>
    <rect x="1440" y="300" width="60" height="18" fill="#c9a24a" ${OUT}/>
  </g>
  <path d="M1346 236 h248 v16 h-248z" fill="#6a4020" ${OUT}/>
  ${time === 'dawn' ? `<polygon class="beam" points="880,140 1280,140 760,900 160,900" fill="#ffe3a0" opacity=".07"/>${Array.from({ length: 16 }, (_, i) => `<circle class="dust" style="--d:${(i * 0.45).toFixed(2)}s" cx="${520 + ((i * 61) % 600)}" cy="${300 + ((i * 97) % 480)}" r="3" fill="#fff3c4"/>`).join('')}` : ''}`, 'layer-back');

  const jarFill = epilogue
    ? '<path d="M212 248 v-70 q0 -10 10 -10 h64 q10 0 10 10 v70z" fill="#e3b341" opacity=".9"/><g fill="#fff3a0">' +
      Array.from({ length: 9 }, (_, i) => `<circle cx="${222 + (i % 3) * 30}" cy="${190 + Math.floor(i / 3) * 20}" r="9" stroke="#8a6a1a" stroke-width="2"/>`).join('') + '</g>'
    : '';
  const mid = svg(`
  <defs><radialGradient id="hfire" cx=".5" cy=".7" r=".6"><stop offset="0" stop-color="#ffd05a" stop-opacity=".8"/><stop offset="1" stop-color="#ff6a2a" stop-opacity="0"/></radialGradient>
  <radialGradient id="hjar" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffe9a0" stop-opacity=".7"/><stop offset="1" stop-color="#ffe9a0" stop-opacity="0"/></radialGradient></defs>
  <rect x="120" y="250" width="520" height="22" fill="#6a4020" ${OUT}/>
  ${epilogue ? '<circle class="jarglow" cx="256" cy="180" r="130" fill="url(#hjar)"/>' : ''}
  <g class="jar">
    <path d="M210 250 v-120 q0 -22 22 -22 h46 q22 0 22 22 v120z" fill="#bfe3f2" fill-opacity=".45" ${OUT}/>
    ${jarFill}
    <rect x="222" y="94" width="66" height="16" rx="4" fill="#c9a24a" ${OUT}/>
    ${epilogue ? '' : '<circle cx="256" cy="190" r="26" fill="#f4efe2" stroke="#1c0f06" stroke-width="5"/><path d="M256 168 l7 14 16 2 -12 11 3 16 -14 -8 -14 8 3 -16 -12 -11 16 -2z" fill="#e3b341" stroke="#1c0f06" stroke-width="3"/>'}
  </g>
  <g transform="translate(400 130)">
    <rect width="150" height="120" fill="#e8d8b0" ${OUT}/>
    <rect x="12" y="12" width="126" height="96" fill="#7a5a8a"/>
    <circle cx="52" cy="72" r="20" fill="#d9a0c8"/><circle cx="100" cy="82" r="14" fill="#f4d6a0"/>
    <path d="M10 108 Q75 60 140 108z" fill="#4a3a60"/>
  </g>
  <g transform="translate(160 330)">
    <rect width="320" height="310" fill="#3a2a22" ${OUT}/>
    <rect x="30" y="70" width="260" height="240" fill="#120a08" ${OUT}/>
    <ellipse class="fireglow" cx="160" cy="260" rx="150" ry="100" fill="url(#hfire)"/>
    <g class="flame"><path d="M130 300 q-34 -70 20 -130 q10 40 40 60 q30 -40 -4 -90 q70 50 36 160z" fill="#ff8a2a" ${OUT}/><path d="M156 300 q-18 -40 8 -76 q22 30 20 76z" fill="#ffd45a"/></g>
    <g class="sparks" fill="#ffd45a">${Array.from({ length: 6 }, (_, i) => `<circle style="--d:${(i * 0.35).toFixed(2)}s" cx="${120 + i * 16}" cy="240" r="3"/>`).join('')}</g>
    <rect x="-20" y="-16" width="360" height="30" fill="#6a4020" ${OUT}/>
  </g>`, 'layer-mid');

  const front = svg(`
  <defs><radialGradient id="hlamp" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffd58a" stop-opacity="${lampGlow}"/><stop offset="1" stop-color="#ffd58a" stop-opacity="0"/></radialGradient></defs>
  <g transform="translate(1000 650)">
    <rect width="420" height="26" rx="4" fill="#7a4a24" ${OUT}/>
    <rect x="34" y="26" width="26" height="190" fill="#5a3418" ${OUT}/><rect x="360" y="26" width="26" height="190" fill="#5a3418" ${OUT}/>
    <g transform="translate(250 -118)"><circle class="lampglow" cx="0" cy="40" r="190" fill="url(#hlamp)"/><path d="M-30 108 h60 v18 h-60z" fill="#c9a24a" ${OUT}/><path d="M-6 108 v-60" ${OUT} fill="none"/><path d="M-52 52 l16 -52 h72 l16 52z" fill="#f2d49a" ${OUT}/></g>
    <g transform="translate(60 -40)"><path d="M0 40 q0 -30 30 -30 h50 q30 0 30 30z" fill="#f4efe2" ${OUT}/><path d="M18 26 h84" stroke="#a0a0a0" stroke-width="3"/></g>
    <g transform="translate(150 -30)"><path d="M0 0 h40 l-4 30 h-32z" fill="#e8d8b0" ${OUT}/><path d="M40 6 q16 2 8 16" fill="none" stroke="#1c0f06" stroke-width="5"/>
      <g class="steam" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".6">
        <path style="--d:0s" d="M12 -6 q-10 -18 0 -36 q10 -18 0 -36"/><path style="--d:.9s" d="M26 -6 q10 -18 0 -36 q-10 -18 0 -36"/></g></g>
  </g>
  <rect class="tint" width="1600" height="900" fill="${night ? '#05061a' : '#1a0c20'}" opacity="${night ? 0.28 : time === 'day' ? 0.04 : 0.14}"/>`, 'layer-front');
  return { back, mid, front };
}

/** Silhouette of the place Lucky travels to, glowing on the horizon. */
function destination(theme: string): string {
  const ink = '#1a0f22';
  const glow = (x: number, y: number, w: number, h: number): string => `<rect class="winlight" x="${x}" y="${y}" width="${w}" height="${h}" fill="#ffd36b"/>`;
  switch (theme) {
    case 'slotHall':
      return `<g fill="${ink}"><rect x="1180" y="260" width="120" height="300"/><rect x="1150" y="200" width="180" height="70" rx="8"/><rect x="1060" y="380" width="340" height="180"/></g>
        <g class="neon"><rect x="1162" y="212" width="156" height="46" rx="6" fill="none" stroke="#ff3b5c" stroke-width="5"/><text x="1240" y="246" text-anchor="middle" font-family="Limelight, serif" font-size="32" fill="#ffd23f">SLOTS</text></g>
        ${[0, 1, 2, 3, 4].map((i) => glow(1080 + i * 64, 420, 26, 40)).join('')}`;
    case 'party':
      return `<g fill="${ink}"><path d="M1060 560 L1160 380 L1260 560z"/><path d="M1200 560 L1300 340 L1400 560z"/></g>
        ${[['#ff6ad5', 1150, 300], ['#ffe14d', 1200, 260], ['#4dd2ff', 1250, 300], ['#7dff6b', 1300, 250]].map(([c, x, y]) => `<g class="balloon" style="--d:${Number(x) / 400}s"><ellipse cx="${x}" cy="${y}" rx="22" ry="28" fill="${c}"/><path d="M${x} ${Number(y) + 28} q6 30 -4 60" stroke="#fff" fill="none" stroke-width="2"/></g>`).join('')}`;
    case 'roulette':
      return `<g fill="${ink}"><rect x="1100" y="420" width="300" height="140"/></g>
        <g class="wheel" style="transform-origin:1250px 330px"><circle cx="1250" cy="330" r="110" fill="${ink}"/>
        ${Array.from({ length: 12 }, (_, i) => `<path d="M1250 330 L${1250 + Math.cos((i * Math.PI) / 6) * 100} ${330 + Math.sin((i * Math.PI) / 6) * 100} A100 100 0 0 1 ${1250 + Math.cos(((i + 1) * Math.PI) / 6) * 100} ${330 + Math.sin(((i + 1) * Math.PI) / 6) * 100}z" fill="${i % 2 ? '#a81e2b' : '#111'}" opacity=".85"/>`).join('')}
        <circle cx="1250" cy="330" r="22" fill="#e3b341"/></g>`;
    case 'menagerie':
      return `<g fill="${ink}"><path d="M1060 560 Q1060 300 1240 280 Q1420 300 1420 560z"/></g>
        <g stroke="#a6e86a" stroke-width="4" fill="none" opacity=".7"><path d="M1100 560 Q1110 330 1240 300 Q1370 330 1380 560"/><path d="M1240 300 V560"/><path d="M1160 560 Q1170 360 1240 300 M1320 560 Q1310 360 1240 300"/></g>
        <g class="eyes" fill="#ffd23f"><circle cx="1190" cy="470" r="5"/><circle cx="1206" cy="470" r="5"/><circle cx="1300" cy="500" r="5"/><circle cx="1316" cy="500" r="5"/></g>`;
    case 'vault':
      return `<g fill="${ink}"><path d="M1040 560 L1120 260 L1380 240 L1440 560z"/></g>
        <g class="vaultdoor"><circle cx="1250" cy="410" r="90" fill="#3a3a3a" stroke="#ff8a1f" stroke-width="6"/><circle cx="1250" cy="410" r="40" fill="none" stroke="#ff8a1f" stroke-width="5"/>
        ${Array.from({ length: 6 }, (_, i) => `<path d="M1250 410 L${1250 + Math.cos((i * Math.PI) / 3) * 40} ${410 + Math.sin((i * Math.PI) / 3) * 40}" stroke="#ff8a1f" stroke-width="5"/>`).join('')}</g>`;
    default:
      // Canterlot Lobby: a grand palace-casino with a dome and towers
      return `<g fill="${ink}"><rect x="1080" y="380" width="340" height="180"/><path d="M1170 380 Q1250 250 1330 380z"/><rect x="1080" y="300" width="36" height="260"/><rect x="1384" y="300" width="36" height="260"/>
        <path d="M1080 300 l18 -60 18 60z"/><path d="M1384 300 l18 -60 18 60z"/><path d="M1246 270 v-50 h8 v50z"/></g>
        ${[0, 1, 2, 3, 4, 5].map((i) => glow(1100 + i * 52, 430, 22, 36)).join('')}<circle class="winlight" cx="1250" cy="330" r="16" fill="#ffd36b"/>`;
  }
}

/** The night train: far = sky + destination, mid = hills and trees rushing by, front = the train and poles. */
export function journeyLayers(time: TimeOfDay, theme: string): SceneLayers {
  const [skyTop, skyBottom] = SKY[time === 'day' ? 'dusk' : time];
  const hills = (y: number, amp: number, color: string): string => {
    let d = `M0 900 L0 ${y}`;
    for (let x = 0; x <= 3200; x += 200) d += ` Q${x + 100} ${y - amp * (x % 400 === 0 ? 1 : 0.5)} ${x + 200} ${y}`;
    return `<path d="${d} L3200 900z" fill="${color}"/>`;
  };
  const trees = Array.from({ length: 16 }, (_, i) => {
    const x = i * 200 + ((i * 53) % 90);
    return `<path d="M${x} 700 l40 -110 40 110z" fill="#120a1a"/><rect x="${x + 34}" y="700" width="12" height="20" fill="#120a1a"/>`;
  }).join('');
  const back = svg(`
  <defs><linearGradient id="jsk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${skyTop}"/><stop offset="1" stop-color="${skyBottom}"/></linearGradient>
  <radialGradient id="jglow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffd36b" stop-opacity=".45"/><stop offset="1" stop-color="#ffd36b" stop-opacity="0"/></radialGradient></defs>
  <rect width="1600" height="900" fill="url(#jsk)"/>
  ${time === 'night' || time === 'dusk' ? stars(60, 1600, 420, 3) : ''}
  <circle cx="300" cy="170" r="46" fill="#f4efd8" opacity=".9"/>
  <ellipse cx="1250" cy="420" rx="380" ry="220" fill="url(#jglow)"/>
  <path d="M0 600 L220 420 L420 560 L640 380 L900 560 L1050 470 L1180 560 L1600 520 V900 H0z" fill="#2a1d3a"/>
  ${destination(theme)}
  <g class="searchlight" style="transform-origin:1250px 560px"><polygon points="1240,560 1260,560 1400,40 1330,40" fill="#fff3c4" opacity=".12"/></g>`, 'layer-back');
  const mid = svg(`<g class="scroll slow">${hills(640, 90, '#24172e')}${hills(640, 90, '#24172e').replace('<path', '<path transform="translate(3200 0)"')}</g>
    <g class="scroll fast">${trees}<g transform="translate(3200 0)">${trees}</g></g>`, 'layer-mid');
  const poles = Array.from({ length: 8 }, (_, i) => `<rect x="${i * 400 + 80}" y="520" width="14" height="260" fill="#0a0610"/><rect x="${i * 400 + 50}" y="530" width="74" height="10" fill="#0a0610"/>`).join('');
  const wire = Array.from({ length: 8 }, (_, i) => `<path d="M${i * 400 + 87} 535 Q${i * 400 + 287} 580 ${i * 400 + 487} 535" stroke="#0a0610" stroke-width="3" fill="none"/>`).join('');
  const front = svg(`
  <g class="scroll faster">${poles}${wire}<g transform="translate(3200 0)">${poles}${wire}</g></g>
  <rect y="790" width="1600" height="110" fill="#0e0812"/>
  <g class="scroll faster" fill="#3a2a30">${Array.from({ length: 40 }, (_, i) => `<rect x="${i * 80}" y="796" width="50" height="10"/>`).join('')}</g>
  <rect y="806" width="1600" height="6" fill="#6a5a60"/>
  <g class="train">
    <g class="smoke" fill="#cfc6d8">${[0, 1, 2, 3].map((i) => `<circle style="--d:${(i * 0.45).toFixed(2)}s" cx="1145" cy="560" r="${26 + i * 6}"/>`).join('')}</g>
    <rect x="1050" y="600" width="240" height="160" rx="18" fill="#2a1430" ${OUT}/>
    <rect x="1120" y="560" width="50" height="50" fill="#2a1430" ${OUT}/>
    <rect x="1270" y="640" width="70" height="120" fill="#7a1424" ${OUT}/>
    <circle cx="1300" cy="690" r="18" fill="#ffe9a0" class="headlamp"/>
    <rect x="560" y="610" width="460" height="150" rx="10" fill="#7a1424" ${OUT}/>
    <rect x="80" y="610" width="460" height="150" rx="10" fill="#7a1424" ${OUT}/>
    ${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<rect class="winlight" x="${110 + i * 112 + (i > 3 ? 30 : 0)}" y="640" width="70" height="56" rx="6" fill="#ffd36b" ${OUT}/>`).join('')}
    <path d="M80 720 h1260" stroke="#c9a24a" stroke-width="8"/>
    ${[160, 300, 440, 640, 780, 920, 1100, 1220].map((x) => `<g class="wheelspin" style="transform-origin:${x}px 770px"><circle cx="${x}" cy="770" r="34" fill="#1a0f12" ${OUT}/><path d="M${x - 30} 770 h60 M${x} 740 v60" stroke="#c9a24a" stroke-width="5"/></g>`).join('')}
  </g>`, 'layer-front');
  return { back, mid, front };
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
export function ponyBust(who: 'lucky' | 'parcel', wear = 0, frame?: BustFrame): string {
  const skeleton = who === 'parcel' && wear >= 4;
  const o = who === 'lucky' ? LUCKY : skeleton ? BONES : PARCEL;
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
  <g class="bust-head">
  <ellipse cx="250" cy="150" rx="94" ry="82" fill="url(#c${id})" ${OUT}/>
  <ellipse cx="338" cy="188" rx="58" ry="44" fill="${o.coat}" ${OUT}/>
  <ellipse cx="352" cy="176" rx="6" ry="9" fill="#1c0f06" opacity=".6"/>
  ${frame ? (frame.open ? TALK_MOUTH.replace('class="talkmouth" ', '') : MOUTH_ART[frame.mood]) : MOUTHS}
  <path d="M176 86 L 196 22 L 238 78z" fill="${o.coat}" ${OUT}/><path d="M192 78 L 200 44 L 222 76z" fill="#e8a0b8" opacity=".7"/>
  ${o.horn ? '<path d="M238 70 L 290 -26 L 270 80z" fill="#f4efe2" stroke="#1c0f06" stroke-width="5" stroke-linejoin="round"/><path d="M252 52 l22 -10 M258 34 l20 -8 M266 16 l16 -6" stroke="#d0a8e0" stroke-width="4"/>' : ''}
  <ellipse cx="288" cy="138" rx="24" ry="30" fill="#fff" ${OUT}/>
  <ellipse cx="294" cy="142" rx="15" ry="20" fill="${o.eye}"/><ellipse cx="297" cy="144" rx="8" ry="12" fill="#1c0f06"/><circle cx="301" cy="134" r="5" fill="#fff"/>
  ${!frame ? `<ellipse class="lid" cx="288" cy="138" rx="26" ry="32" fill="${o.coat}" ${OUT}/>` : frame.blink ? `<ellipse cx="288" cy="138" rx="26" ry="32" fill="${o.coat}" ${OUT}/><path d="M264 140 q24 14 48 0" fill="none" stroke="#1c0f06" stroke-width="5"/>` : ''}
  ${frame ? brow(frame.mood, '') : BROWS}
  <ellipse cx="270" cy="196" rx="20" ry="11" fill="#f08aa8" opacity=".4"/>
  ${o.hat ? '<path d="M150 112 C 160 40, 270 20, 316 92 C 270 80, 200 90, 150 112z" fill="#2a1d4a" stroke="#1c0f06" stroke-width="5" stroke-linejoin="round"/><path d="M168 98 C 220 72, 270 70, 306 88" fill="none" stroke="#c9a24a" stroke-width="6"/>' : ''}
  ${o.cap ? '<path d="M164 112 C 170 42, 270 28, 318 98 L 346 104 C 348 112 332 118 316 112 C 270 100 210 104 164 112z" fill="#2f5aa8" stroke="#1c0f06" stroke-width="5" stroke-linejoin="round"/><circle cx="246" cy="62" r="13" fill="#e3b341" stroke="#1c0f06" stroke-width="4"/><path d="M246 54 v16 M238 62 h16" stroke="#1c0f06" stroke-width="3"/>' : ''}
  ${who === 'parcel' ? parcelWounds(wear) : ''}
  </g>
</svg>`;
}

const BONES: BustOptions = { coat: '#ece6d2', coatShade: '#b9b097', mane: ['#d8d0b8'], eye: '#ff2a2a', wing: true };

/**
 * Postmare Parcel comes back more battered after every floor: a bandage, a bruised eye and a torn
 * cap, an eye patch and stitches; at 4 she is a skull (and Lucky does not notice).
 */
function parcelWounds(wear: number): string {
  const ink = 'stroke="#1c0f06" stroke-width="4" stroke-linejoin="round"';
  if (wear >= 4) {
    return `<ellipse cx="288" cy="138" rx="27" ry="33" fill="#0d0a09"/><circle class="skull-eye" cx="294" cy="144" r="6" fill="#ff3a2a"/>
      <ellipse cx="350" cy="178" rx="8" ry="11" fill="#0d0a09"/>
      <path d="M318 212 h50" stroke="#1c0f06" stroke-width="4"/><path d="M326 204 v16 M336 205 v16 M346 206 v16 M356 205 v15" stroke="#1c0f06" stroke-width="3"/>
      <path d="M230 120 l14 22 -8 18" stroke="#1c0f06" stroke-width="3" fill="none"/>
      <path d="M170 300 q70 22 140 0 M166 342 q76 22 152 0 M164 384 q82 22 164 0" stroke="#1c0f06" stroke-width="7" fill="none" transform="translate(0 0)"/>`;
  }
  let out = '';
  if (wear >= 1) {
    out += `<path d="M178 112 L318 80 L324 104 L186 138z" fill="#f4f0e8" ${ink}/><path d="M232 104 l8 18 M262 98 l8 18" stroke="#c8c0b0" stroke-width="3"/>`;
    out += `<rect x="300" y="196" width="36" height="15" rx="7" transform="rotate(-22 318 203)" fill="#f2c9a0" ${ink}/>`;
  }
  if (wear >= 2) {
    out += '<ellipse cx="288" cy="138" rx="31" ry="37" fill="none" stroke="#5a2a6a" stroke-width="11" opacity=".75"/>';
    out += `<path d="M150 440 L340 292" stroke="#f4f0e8" stroke-width="30" stroke-linecap="round"/><path d="M150 440 L340 292" stroke="#1c0f06" stroke-width="3" fill="none" stroke-dasharray="6 10"/>`;
  }
  if (wear >= 3) {
    out += `<path d="M196 96 L346 176" stroke="#111" stroke-width="7"/><ellipse cx="290" cy="140" rx="29" ry="34" fill="#111" ${ink}/>`;
    out += '<path d="M330 160 l20 30 M330 170 l8 -5 M336 180 l8 -5 M342 190 l8 -5" stroke="#1c0f06" stroke-width="3"/>';
  }
  return out;
}

/** Brows and mouths for every mood; CSS shows the ones matching the bust's data-mood. */
const BROW_PATHS: Record<Mood, string> = {
  neutral: 'M262 108 q24 -14 44 4', happy: 'M262 100 q24 -20 44 -2', angry: 'M258 96 q26 8 50 22',
  surprised: 'M262 92 q24 -22 44 -6', sad: 'M262 116 q24 -4 44 -20', smirk: 'M262 112 q24 -8 44 -6',
};
const MOUTH_ART: Record<Mood, string> = {
  neutral: '<path d="M322 214 q22 12 44 -2" fill="none" stroke="#1c0f06" stroke-width="4" stroke-linecap="round"/>',
  happy: '<path d="M316 206 q28 30 54 -2 q-26 12 -54 2z" fill="#7a1a2a" stroke="#1c0f06" stroke-width="4" stroke-linejoin="round"/>',
  angry: '<path d="M322 222 q22 -10 44 0" fill="none" stroke="#1c0f06" stroke-width="5" stroke-linecap="round"/>',
  surprised: '<ellipse cx="344" cy="218" rx="10" ry="13" fill="#7a1a2a" stroke="#1c0f06" stroke-width="4"/>',
  sad: '<path d="M324 224 q20 -12 42 2" fill="none" stroke="#1c0f06" stroke-width="4" stroke-linecap="round"/>',
  smirk: '<path d="M322 216 q18 4 44 -10" fill="none" stroke="#1c0f06" stroke-width="4" stroke-linecap="round"/>',
};
const TALK_MOUTH = '<ellipse class="talkmouth" cx="344" cy="216" rx="15" ry="9" fill="#5a1020" stroke="#1c0f06" stroke-width="4"/>';
const MOODS = Object.keys(BROW_PATHS) as Mood[];
const brow = (m: Mood, cls: string): string => `<path class="${cls}" d="${BROW_PATHS[m]}" fill="none" stroke="#1c0f06" stroke-width="7" stroke-linecap="round"/>`;
const BROWS = MOODS.map((m) => brow(m, `brow m-${m}`)).join('');
// the talking mouth opens and closes while the typewriter runs
const MOUTHS = MOODS.map((m) => `<g class="mouth m-${m}">${MOUTH_ART[m]}</g>`).join('') + TALK_MOUTH;

/** One frozen frame of a bust (for the pixel-art portraits, which cannot use CSS). */
export interface BustFrame {
  readonly mood: Mood;
  readonly open: boolean;
  readonly blink: boolean;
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
