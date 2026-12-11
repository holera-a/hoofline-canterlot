import { BUFFS, type BuffId } from '../domain/content/buffs';
import { WEAPONS, WEAPON_ORDER, type WeaponId } from '../domain/content/weapons';
import { Minimap } from './Minimap';
import { LOCK_ICON, weaponIcon } from './weaponIcons';
import type { Texts } from './texts';
import type { EventBus } from '../application/EventBus';
import type { ScenePort } from '../application/ports';
import type { RunSession } from '../application/RunSession';
import { SYMBOLS, type Reels, type SpinKind, type SymbolId } from '../domain/rules/slotmath';
import { h, hex, setText, show } from './dom';
import { symbolSvg } from './symbols';
import { CoinShower } from './CoinShower';

/** Combo counts that get a banner (text: `combo.<n>`). */
const COMBO_CALLS: ReadonlySet<number> = new Set([5, 10, 15, 20, 30, 40]);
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
  private readonly lever: HTMLElement;
  private readonly edgeFlash: HTMLElement;
  private readonly coins: CoinShower;
  private readonly reelWindows: HTMLElement[] = [];
  private readonly reelCaption: HTMLElement;
  private readonly bossBar: HTMLElement;
  private readonly bossFill: HTMLElement;
  private readonly bossName: HTMLElement;
  private readonly banner: HTMLElement;
  private readonly popups: HTMLElement;
  private readonly healFlash: HTMLElement;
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

  private readonly t: (key: string, params?: Readonly<Record<string, string | number>>) => string;

  constructor(parent: HTMLElement, bus: EventBus, private readonly scene: ScenePort, private readonly tx: Texts) {
    this.t = (key, params) => tx.tr.t(key, params);
    const t = this.t;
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

    this.minimap = new Minimap(root, tx);

    this.bossBar = h('div', 'boss-bar', '', root);
    this.bossName = h('div', 'boss-name', '', this.bossBar);
    this.bossFill = h('div', 'boss-fill', '<i></i>', this.bossBar);

    const bl = h('div', 'hud-bl', '', root);
    this.weaponCard = h('div', 'weapon-card', '', bl);
    this.weapons = h('div', 'weapons', '', bl);
    this.dash = h('div', 'dash panel', '<span></span><div class="bar"><i></i></div>', bl);
    tx.bind(this.dash.firstElementChild as HTMLElement, () => t('hud.dash'));

    const br = h('div', 'hud-br', '', root);
    this.buffs = h('div', 'buffs', '', br);
    // LUCKY STREAK sits top centre under the score: the hook of the game should be in plain sight
    this.reelBox = h('div', 'lucky panel', '', tc);
    h('div', 'lucky-rays', '', this.reelBox);
    this.lever = h('div', 'lucky-lever', '<i></i><b></b>', this.reelBox);
    // marquee bulbs chasing around the panel (faster while the combo is hot)
    const bulbs = h('div', 'lucky-bulbs', '', this.reelBox);
    // 9 on top (left to right) and 9 below (right to left) so the chase runs around
    for (let i = 0; i < 18; i++) h('i', '', '', bulbs).style.setProperty('--i', String(i < 9 ? i : 26 - i));
    tx.bind(h('div', 'lucky-title', '', this.reelBox), () => t('hud.lucky'));
    const strip = h('div', 'lucky-reels', '', this.reelBox);
    for (let i = 0; i < 3; i++) this.reelWindows.push(h('div', 'reel', symbolSvg(SYMBOLS[(i * 2) % 6]!), strip));
    this.reelCaption = tx.bind(h('div', 'lucky-caption', '', this.reelBox), () => t('hud.luckyCaption'));

    this.edgeFlash = h('div', 'edge-flash', '', root);
    this.coins = new CoinShower(root);
    this.banner = h('div', 'banner', '', root);
    this.clearCard = h('div', 'clear-card', '', root);
    this.popups = h('div', 'popups', '', root);
    this.healFlash = h('div', 'heal-flash', '', root);
    this.hint = tx.bind(h('div', 'hint', '', root), () => t('hud.hint'));
    tx.tr.onChange(() => { this.lastWeaponKey = ''; this.lastBuffKey = ''; });

    this.listen(bus);
  }

  private listen(bus: EventBus): void {
    bus.on('reelsSpun', (e) => this.spinReels(e.reels, e.kind));
    bus.on('weaponChanged', (e) => this.showWeaponCard(e.weapon));
    bus.on('streakEffect', (e) => this.showBanner(this.t(e.name), this.t(e.text, e.params), hex(e.color)));
    bus.on('wingCleared', () => this.showBanner(this.t('banner.wing'), this.t('banner.wingText'), '#e3b341'));
    bus.on('roundStarted', (e) => this.showBanner(this.t(e.label), this.t('banner.round', { round: e.round, total: e.total }), '#e9a3b5'));
    bus.on('bossAppeared', (e) => this.showBanner(this.t(`enemy.${e.enemy}.name`).toUpperCase(), this.t(`boss.${e.enemy}.title`), '#e9d9b0'));
    bus.on('bossAttack', (e) => {
      // name the special attack so the player learns to read it
      if (e.attack === 'enrage') this.showBanner(this.t('boss.enrage'), this.t('boss.stage', { stage: e.stage }), '#d0303f');
      else this.showBanner(this.t(`attack.${e.attack}`), this.t(`enemy.${e.enemy}.name`), '#e3b341');
    });
    bus.on('rouletteWin', (e) => this.popupAt(e.x, e.z, this.t('hud.bitsPopup', { n: e.bits }), '#e3b341', true));
    bus.on('comboBroken', () => this.reelCaption.classList.remove('hot'));
    bus.on('enemyKilled', (e) => {
      if (e.points > 0 && COMBO_CALLS.has(e.combo)) this.showBanner(this.t(`combo.${e.combo}`), this.t('combo.inARow', { n: e.combo }), '#e3b341');
      if (e.points > 0) this.popupAt(e.x, e.z, `+${e.points}`, e.multiplier >= 3 ? '#ffe14d' : '#ffffff', e.multiplier >= 5);
    });
    bus.on('slowMotion', (e) => {
      this.root.style.setProperty('--slow', `${e.seconds}s`);
      this.root.classList.remove('slowmo');
      void this.root.offsetWidth;
      this.root.classList.add('slowmo');
    });
    bus.on('appleEaten', (e) => {
      this.popupAt(e.x, e.z, this.t('hud.apple'), '#ff5a64', true);
      this.healFlash.classList.remove('on');
      void this.healFlash.offsetWidth;
      this.healFlash.classList.add('on');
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
        `<div class="cc-title">${this.t('clear.title')}</div><div class="cc-grade g-${e.grade}">${e.grade}</div>` +
        `<div class="cc-stats"><span>${this.t('clear.time')} <b>${m}:${s}</b></span><span>${this.t('clear.combo')} <b>${e.bestCombo}</b></span>` +
        `<span>${this.t('clear.kills')} <b>${e.kills}</b></span><span>${this.t('clear.hits')} <b>${e.damageTaken}</b></span></div>` +
        `<div class="cc-hint">${this.t('clear.hint')}</div>`;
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
      `<div class="wc-icon">${weaponIcon(id)}</div><div class="wc-body"><div class="wc-name">${this.t(`weapon.${id}.name`)}</div><div class="wc-lore">${this.t(`weapon.${id}.lore`)}</div>` +
      `<div class="wc-stats"><span>${this.t('wc.rate')} ${pips(rate)}</span><span>${this.t('wc.power')} ${pips(power)}</span><span>${this.t('wc.reach')} ${pips(reach)}</span></div></div>`;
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
    this.reelBox.classList.remove('pair', 'jackpot', 'alicorn', 'won');
    this.reelBox.classList.add('spinning');
    for (const w of this.reelWindows) w.classList.add('rolling');
    this.lever.classList.remove('pull');
    void this.lever.offsetWidth;
    this.lever.classList.add('pull');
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
        w.classList.remove('land', 'rolling');
        void w.offsetWidth;
        w.classList.add('land');
        if (i === 2) {
          clearInterval(ticker);
          this.reelBox.classList.remove('spinning');
          if (kind !== 'mixed') {
            this.reelBox.classList.remove('won');
            void this.reelBox.offsetWidth;
            this.reelBox.classList.add(kind, 'won');
            this.celebrate(kind);
          }
          setText(this.reelCaption, this.t(`reel.${kind}`));
        }
      }, SPIN_MS[i]);
    });
  }

  /** Coins burst out of the reels, the screen edges flash; bigger wins, bigger party. */
  private celebrate(kind: SpinKind): void {
    const r = this.reelBox.getBoundingClientRect();
    const base = this.root.getBoundingClientRect();
    const at = { x: r.left + r.width / 2 - base.left, y: r.bottom - base.top - 20 };
    const rainbow = kind === 'alicorn';
    this.coins.burst(at, kind === 'pair' ? 18 : kind === 'jackpot' ? 50 : 90, rainbow);
    if (kind !== 'pair') this.coins.shower(rainbow ? 1.6 : 0.8, rainbow);
    this.edgeFlash.className = 'edge-flash';
    void this.edgeFlash.offsetWidth;
    this.edgeFlash.className = `edge-flash ${kind}`;
  }

  update(session: RunSession, dt: number): void {
    this.coins.update(dt);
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
    setText(this.bits, this.t('hud.bits', { n: Math.floor(p.bits) }));

    // score + combo
    setText(this.score, session.combo.score.toLocaleString(this.tx.tr.lang === 'uk' ? 'uk-UA' : 'en-US'));
    const c = session.combo;
    this.combo.classList.toggle('on', c.count > 0);
    setText(this.combo, c.count > 0 ? this.t('hud.combo', { m: c.multiplier, n: c.count }) : '');
    (this.comboBar.firstElementChild as HTMLElement).style.transform = `scaleX(${c.timeLeft01})`;
    this.comboBar.style.opacity = c.count > 0 ? '1' : '0';

    // level + objective
    setText(this.levelName, `${session.levelIndex}. ${this.t(`level.${world.spec.theme}.name`).toUpperCase()}`);
    const o = world.objective;
    let label = o ? this.tx.tr.m(o.label) : '';
    let frac = o && o.target > 0 ? o.current / o.target : 0;
    if (world.phase === 'cleared') {
      label = this.t('hud.goElevator');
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
      setText(this.bossName, this.t(`enemy.${boss.def.id}.name`).toUpperCase());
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
          return `<div class="weapon locked" title="${this.t('hud.lockedTitle')}"><b>${i + 1}</b><div class="w-icon">${LOCK_ICON}</div><span>${this.t('hud.locked')}</span><em>${this.t('hud.lockedWhere')} &#9733;</em></div>`;
        }
        return `<div class="weapon${id === p.current ? ' active' : ''}" style="--c:${hex(w.color)}"><b>${i + 1}</b><div class="w-icon">${weaponIcon(id)}</div><span>${this.t(`weapon.${id}.name`)}</span><em>${this.t(`weapon.${id}.tag`)} &middot; ${this.t('hud.lv', { n: p.weaponLevel(id) })}</em></div>`;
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
        .map((id) => `<div class="buff" data-id="${id}" style="--c:${hex(BUFFS[id].color)}"><span>${this.t(`buff.${id}.name`)}</span><i></i></div>`)
        .join('');
    }
    for (const node of Array.from(this.buffs.children) as HTMLElement[]) {
      const id = node.dataset.id as BuffId;
      (node.querySelector('i') as HTMLElement).style.transform = `scaleX(${Math.min(1, (p.buffs[id] ?? 0) / BUFFS[id].duration)})`;
    }
    this.reelBox.classList.toggle('alicorn-mode', p.hasBuff('alicorn'));
    this.reelBox.classList.toggle('hot', c.count >= 5);

    // transient texts
    this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    this.banner.classList.toggle('visible', this.bannerTimer > 0);
    this.cardTimer = Math.max(0, this.cardTimer - dt);
    this.clearCard.classList.toggle('visible', this.cardTimer > 0);
    if (session.phase === 'level' && world.phase === 'fighting') this.hintTimer = Math.max(0, this.hintTimer - dt);
    this.hint.classList.toggle('visible', this.hintTimer > 0 && session.levelIndex === 1);
  }
}
