import { BUFFS, type BuffId } from '../domain/content/buffs';
import { WEAPONS, WEAPON_ORDER, type WeaponId } from '../domain/content/weapons';
import { Minimap } from './Minimap';
import { LOCK_ICON, WEAPON_TAGS, weaponIcon } from './weaponIcons';
import type { EventBus } from '../application/EventBus';
import type { ScenePort } from '../application/ports';
import type { RunSession } from '../application/RunSession';
import { SYMBOLS, type Reels, type SpinKind, type SymbolId } from '../domain/rules/slotmath';
import { h, hex, setText, show } from './dom';
import { symbolSvg } from './symbols';

const COMBO_CALLS: Readonly<Record<number, string>> = { 5: 'ON A ROLL', 10: 'HOT HOOVES', 15: 'UNSTOPPABLE', 20: 'THE HOUSE IS ON FIRE', 30: 'LEGENDARY', 40: 'ALICORN OF CHAOS' };
const SPIN_MS = [260, 420, 580];

/** The in-level heads-up display: health, score, combo, weapons, objective and the LUCKY STREAK reels. */
export class Hud {
  readonly root: HTMLElement;
  private readonly hearts: HTMLElement;
  private readonly bits: HTMLElement;
  private readonly score: HTMLElement;
  private readonly combo: HTMLElement;
  private readonly comboBar: HTMLElement;
  private readonly levelName: HTMLElement;
  private readonly objective: HTMLElement;
  private readonly objectiveBar: HTMLElement;
  private readonly weapons: HTMLElement;
  private readonly dash: HTMLElement;
  private readonly buffs: HTMLElement;
  private readonly reelBox: HTMLElement;
  private readonly reelWindows: HTMLElement[] = [];
  private readonly reelCaption: HTMLElement;
  private readonly bossBar: HTMLElement;
  private readonly bossFill: HTMLElement;
  private readonly bossName: HTMLElement;
  private readonly banner: HTMLElement;
  private readonly popups: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly clearCard: HTMLElement;
  private bannerTimer = 0;
  private cardTimer = 0;
  private spinToken = 0;
  private lastHeartKey = '';
  private lastWeaponKey = '';
  private readonly weaponCard: HTMLElement;
  private readonly minimap: Minimap;
  private lastBuffKey = '';
  private hintTimer = 9;

  constructor(parent: HTMLElement, bus: EventBus, private readonly scene: ScenePort) {
    const root = (this.root = h('div', 'hud', '', parent));

    const tl = h('div', 'hud-tl panel', '', root);
    this.hearts = h('div', 'hearts', '', tl);
    this.bits = h('div', 'bits', '', tl);

    const tc = h('div', 'hud-tc', '', root);
    this.score = h('div', 'score', '0', tc);
    this.combo = h('div', 'combo', '', tc);
    this.comboBar = h('div', 'combo-bar', '<i></i>', tc);

    const tr = h('div', 'hud-tr panel', '', root);
    this.levelName = h('div', 'level-name', '', tr);
    this.objective = h('div', 'objective', '', tr);
    this.objectiveBar = h('div', 'obj-bar', '<i></i>', tr);

    this.minimap = new Minimap(root);

    this.bossBar = h('div', 'boss-bar', '', root);
    this.bossName = h('div', 'boss-name', '', this.bossBar);
    this.bossFill = h('div', 'boss-fill', '<i></i>', this.bossBar);

    const bl = h('div', 'hud-bl', '', root);
    this.weaponCard = h('div', 'weapon-card', '', bl);
    this.weapons = h('div', 'weapons', '', bl);
    this.dash = h('div', 'dash panel', '<span>DASH</span><div class="bar"><i></i></div>', bl);

    const br = h('div', 'hud-br', '', root);
    this.buffs = h('div', 'buffs', '', br);
    this.reelBox = h('div', 'lucky panel', '', br);
    h('div', 'lucky-title', 'LUCKY STREAK', this.reelBox);
    const strip = h('div', 'lucky-reels', '', this.reelBox);
    for (let i = 0; i < 3; i++) this.reelWindows.push(h('div', 'reel', symbolSvg(SYMBOLS[(i * 2) % 6]!), strip));
    this.reelCaption = h('div', 'lucky-caption', 'every kill pulls the lever', this.reelBox);

    this.banner = h('div', 'banner', '', root);
    this.clearCard = h('div', 'clear-card', '', root);
    this.popups = h('div', 'popups', '', root);
    this.hint = h(
      'div', 'hint',
      '<b>WASD</b> move &nbsp; <b>MOUSE</b> aim &amp; <b>LMB</b> fire &nbsp; <b>SPACE</b> dash &nbsp; <b>RMB/E</b> kick &nbsp; <b>1-5 / WHEEL</b> weapons &nbsp; <b>P</b> pause',
      root,
    );

    this.listen(bus);
  }

  private listen(bus: EventBus): void {
    bus.on('reelsSpun', (e) => this.spinReels(e.reels, e.kind));
    bus.on('weaponChanged', (e) => this.showWeaponCard(e.weapon));
    bus.on('streakEffect', (e) => this.showBanner(e.name, e.text, hex(e.color)));
    bus.on('wingCleared', () => this.showBanner('WING CLEARED', 'Checkpoint saved - VIP door unlocked', '#e3b341'));
    bus.on('roundStarted', (e) => this.showBanner(e.label, `Round ${e.round} / ${e.total}`, '#e9a3b5'));
    bus.on('bossAppeared', (e) => this.showBanner(e.name.toUpperCase(), 'Spirit of Chaos', '#e9d9b0'));
    bus.on('rouletteWin', (e) => this.popupAt(e.x, e.z, `+${e.bits} BITS`, '#e3b341', true));
    bus.on('comboBroken', () => this.reelCaption.classList.remove('hot'));
    bus.on('enemyKilled', (e) => {
      const milestone = e.points > 0 ? COMBO_CALLS[e.combo] : undefined;
      if (milestone) this.showBanner(milestone, `${e.combo} kills in a row`, '#e3b341');
      if (e.points > 0) this.popupAt(e.x, e.z, `+${e.points}`, e.multiplier >= 3 ? '#ffe14d' : '#ffffff', e.multiplier >= 5);
    });
    bus.on('slowMotion', (e) => {
      this.root.style.setProperty('--slow', `${e.seconds}s`);
      this.root.classList.remove('slowmo');
      void this.root.offsetWidth;
      this.root.classList.add('slowmo');
    });
    bus.on('playerHurt', () => {
      this.root.classList.remove('hurt');
      void this.root.offsetWidth;
      this.root.classList.add('hurt');
    });
    bus.on('levelCleared', (e) => {
      const m = Math.floor(e.seconds / 60);
      const s = Math.floor(e.seconds % 60).toString().padStart(2, '0');
      this.clearCard.innerHTML =
        `<div class="cc-title">FLOOR CLEARED</div><div class="cc-grade g-${e.grade}">${e.grade}</div>` +
        `<div class="cc-stats"><span>TIME <b>${m}:${s}</b></span><span>BEST COMBO <b>${e.bestCombo}</b></span>` +
        `<span>KILLS <b>${e.kills}</b></span><span>HITS TAKEN <b>${e.damageTaken}</b></span></div>` +
        `<div class="cc-hint">Return to the golden elevator</div>`;
      this.cardTimer = 4.5;
    });
  }

  /** A card above the weapon bar that names the weapon, describes it and rates its handling. */
  private showWeaponCard(id: WeaponId): void {
    const w = WEAPONS[id];
    const pips = (v: number): string => '<i class="on"></i>'.repeat(v) + '<i></i>'.repeat(5 - v);
    const rate = Math.min(5, Math.max(1, Math.round(w.rate / 2.8)));
    const power = Math.min(5, Math.max(1, Math.round((w.damage * w.pellets * 0.55) + (w.explode ? 1 : 0))));
    const reach = Math.min(5, Math.max(1, Math.round((w.speed * w.life) / 8)));
    this.weaponCard.style.setProperty('--c', hex(w.color));
    this.weaponCard.innerHTML =
      `<div class="wc-icon">${weaponIcon(id)}</div><div class="wc-body"><div class="wc-name">${w.name}</div><div class="wc-lore">${w.lore}</div>` +
      `<div class="wc-stats"><span>RATE ${pips(rate)}</span><span>POWER ${pips(power)}</span><span>REACH ${pips(reach)}</span></div></div>`;
    this.weaponCard.classList.remove('pop');
    void this.weaponCard.offsetWidth;
    this.weaponCard.classList.add('pop');
  }

  private popupAt(x: number, z: number, text: string, color: string, big: boolean): void {
    const p = this.scene.worldToScreen(x, z);
    if (!p) return;
    while (this.popups.childElementCount > 28) this.popups.firstElementChild?.remove();
    const el = h('div', big ? 'popup big' : 'popup', text, this.popups);
    el.style.left = `${p.x}px`;
    el.style.top = `${p.y}px`;
    el.style.color = color;
    setTimeout(() => el.remove(), 900);
  }

  private showBanner(title: string, text: string, color: string): void {
    this.banner.innerHTML = `<div class="b-title" style="color:${color}">${title}</div><div class="b-text">${text}</div>`;
    this.banner.classList.remove('pop');
    void this.banner.offsetWidth;
    this.banner.classList.add('pop');
    this.bannerTimer = 2.2;
  }

  /** Animates the three reels: they cycle quickly and stop left to right. */
  private spinReels(reels: Reels, kind: SpinKind): void {
    const token = ++this.spinToken;
    this.reelBox.classList.remove('pair', 'jackpot', 'alicorn');
    this.reelBox.classList.add('spinning');
    const ticker = setInterval(() => {
      if (token !== this.spinToken) return clearInterval(ticker);
      this.reelWindows.forEach((w, i) => {
        if (w.dataset.done !== String(token)) w.innerHTML = symbolSvg(SYMBOLS[Math.floor(Math.random() * 6)]!);
        void i;
      });
    }, 55);
    reels.forEach((sym: SymbolId, i) => {
      setTimeout(() => {
        if (token !== this.spinToken) return;
        const w = this.reelWindows[i]!;
        w.innerHTML = symbolSvg(sym);
        w.dataset.done = String(token);
        w.classList.remove('land');
        void w.offsetWidth;
        w.classList.add('land');
        if (i === 2) {
          clearInterval(ticker);
          this.reelBox.classList.remove('spinning');
          if (kind !== 'mixed') this.reelBox.classList.add(kind);
          setText(this.reelCaption, kind === 'mixed' ? 'no match' : kind === 'pair' ? 'PAIR - warm streak!' : kind === 'jackpot' ? 'TRIPLE!!!' : 'ALICORN!!!');
        }
      }, SPIN_MS[i]);
    });
  }

  update(session: RunSession, dt: number): void {
    const world = session.world;
    if (!world) return;
    const p = world.player;

    // hearts (apples) + shield pips
    const heartKey = `${p.hp}/${p.maxHp}/${p.shield}`;
    if (heartKey !== this.lastHeartKey) {
      this.lastHeartKey = heartKey;
      let html = '';
      for (let i = 0; i < p.maxHp; i++) html += `<span class="heart${i < p.hp ? '' : ' empty'}">${symbolSvg('apple')}</span>`;
      for (let i = 0; i < p.shield; i++) html += '<span class="shield-pip"></span>';
      this.hearts.innerHTML = html;
    }
    setText(this.bits, `${Math.floor(p.bits)} BITS`);

    // score + combo
    setText(this.score, session.combo.score.toLocaleString('en-US'));
    const c = session.combo;
    this.combo.classList.toggle('on', c.count > 0);
    setText(this.combo, c.count > 0 ? `x${c.multiplier}  COMBO ${c.count}` : '');
    (this.comboBar.firstElementChild as HTMLElement).style.transform = `scaleX(${c.timeLeft01})`;
    this.comboBar.style.opacity = c.count > 0 ? '1' : '0';

    // level + objective
    setText(this.levelName, `${session.levelIndex}. ${world.spec.name.toUpperCase()}`);
    const o = world.objective;
    let label = o?.label ?? '';
    let frac = o && o.target > 0 ? o.current / o.target : 0;
    if (world.phase === 'cleared') {
      label = 'FLOOR CLEARED - GO TO THE GOLDEN ELEVATOR';
      frac = 1;
    }
    const timer = o?.timer != null && world.phase === 'fighting' ? `  (${Math.ceil(o.timer)}s)` : '';
    const count = o && o.target > 1 && world.phase !== 'cleared' ? `  ${o.current}/${o.target}` : '';
    setText(this.objective, `${label}${count}${timer}`);
    (this.objectiveBar.firstElementChild as HTMLElement).style.transform = `scaleX(${Math.min(1, frac)})`;

    // boss
    const boss = world.boss;
    show(this.bossBar, !!boss && boss.alive);
    if (boss && boss.alive) {
      setText(this.bossName, boss.def.name.toUpperCase());
      (this.bossFill.firstElementChild as HTMLElement).style.transform = `scaleX(${Math.max(0, boss.hp / boss.maxHp)})`;
    }

    this.minimap.update(session, dt);

    // weapons
    const owned = p.ownedWeapons();
    const wKey = `${owned.join()}|${p.current}|${owned.map((w) => p.weaponLevel(w)).join()}`;
    if (wKey !== this.lastWeaponKey) {
      this.lastWeaponKey = wKey;
      // All five slots are always visible, in a fixed order, so the number keys never move around.
      this.weapons.innerHTML = WEAPON_ORDER.map((id, i) => {
        const w = WEAPONS[id];
        if (!owned.includes(id)) {
          return `<div class="weapon locked" title="Find this weapon in the Cashier's Cage (star cards)"><b>${i + 1}</b><div class="w-icon">${LOCK_ICON}</div><span>LOCKED</span><em>CASINO &#9733;</em></div>`;
        }
        return `<div class="weapon${id === p.current ? ' active' : ''}" style="--c:${hex(w.color)}"><b>${i + 1}</b><div class="w-icon">${weaponIcon(id)}</div><span>${w.name}</span><em>${WEAPON_TAGS[id]} &middot; LV${p.weaponLevel(id)}</em></div>`;
      }).join('');
    }
    const dashFill = p.dashCooldown <= 0 ? 1 : 1 - Math.min(1, p.dashCooldown / 1.2);
    ((this.dash.querySelector('i')) as HTMLElement).style.transform = `scaleX(${dashFill})`;
    this.dash.classList.toggle('ready', p.dashCooldown <= 0);

    // buffs
    const active = (Object.keys(p.buffs) as BuffId[]).filter((id) => (p.buffs[id] ?? 0) > 0);
    const bKey = active.join();
    if (bKey !== this.lastBuffKey) {
      this.lastBuffKey = bKey;
      this.buffs.innerHTML = active
        .map((id) => `<div class="buff" data-id="${id}" style="--c:${hex(BUFFS[id].color)}"><span>${BUFFS[id].name}</span><i></i></div>`)
        .join('');
    }
    for (const node of Array.from(this.buffs.children) as HTMLElement[]) {
      const id = node.dataset.id as BuffId;
      (node.querySelector('i') as HTMLElement).style.transform = `scaleX(${Math.min(1, (p.buffs[id] ?? 0) / BUFFS[id].duration)})`;
    }
    this.reelBox.classList.toggle('alicorn-mode', p.hasBuff('alicorn'));

    // transient texts
    this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    this.banner.classList.toggle('visible', this.bannerTimer > 0);
    this.cardTimer = Math.max(0, this.cardTimer - dt);
    this.clearCard.classList.toggle('visible', this.cardTimer > 0);
    if (session.phase === 'level' && world.phase === 'fighting') this.hintTimer = Math.max(0, this.hintTimer - dt);
    this.hint.classList.toggle('visible', this.hintTimer > 0 && session.levelIndex === 1);
  }
}
