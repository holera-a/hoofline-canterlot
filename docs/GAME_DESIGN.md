# Game Design Document — *Hoofline Canterlot: Lucky Streak*

> **One-line pitch:** *Hotline Miami* in a Vegas casino run by Discord, starring ponies.
> Clear lavish casino buildings room by room, and **every kill pulls the lever** of a live slot machine
> that decides which power-ups you get.

## 1. Design pillars

| Pillar | What it means in practice |
|---|---|
| **Fast & lethal** | Top-down, 3 apples of health, a dash and a kick. Standing still is death; restart is one key. |
| **Hotline Miami structure** | You clear *buildings* room by room. Enemies guard rooms, patrol and are **alerted by sight or noise** — every gunshot wakes the neighbours. You only see enemies you have line of sight to. |
| **Juicy** | Bloom, chromatic aberration, screen shake, hit-stop, slow-motion finishers, particles, a synth soundtrack that follows your combo. |
| **Risk = reward** | Bits are score *and* the stake for casino re-spins and the **buy-in** that revives you. Greed has a price. |
| **A hook that shows itself** | The Lucky Streak reels (see §3) are visible, understandable in seconds and different every time — ideal for a demo. |
| **Pony lore** | Every enemy, weapon and upgrade is a wink at the show ([LORE.md](LORE.md)). |

## 2. Core loop

```mermaid
flowchart LR
    A[Level intro] --> B[Clear rooms / complete the activity]
    B --> C[Level cleared: grade S-D<br/>golden elevator opens]
    C --> D[Cashier's Cage<br/>free spin → 3 cards → pick 1<br/>optional re-spin for bits]
    D --> E[Next level]
    B -- die --> F{BUY IN?}
    F -- pay bits --> B
    F -- no --> G[Game over → R = new run]
    E -- after level 5 --> H[Victory → endless mode]
```

### The run — 5 levels

| # | Level | Type | What you do | Length (FULL) |
|---|---|---|---|---|
| 1 | **Canterlot Lobby** | Clear | ~10 rooms, 3 wings. Drones and a few mages. Teaches doorways, noise and the kick. | ~3 min |
| 2 | **Slot Hall** | Clear | ~12 rooms, 3 wings. Mages, first timberwolves, lots of cover (slot cabinets). | ~4 min |
| 3 | *Random per run:* **Pinkie's Party Room** *or* **Roulette Pit** | Activity | see §4 | ~3-4 min |
| 4 | **Discord's Menagerie** | Clear | ~14 rooms, 4 wings. Wolves and mages in crossfires. | ~5 min |
| 5 | **Discord's Vault** | Boss | 3 phases, 360 HP. Killing him wins the run. | ~4-5 min |

After level 5 the **victory** screen offers **endless mode**: levels repeat with more enemy health and bigger budgets.

**Two run modes** use the exact same code and differ only in the level sizes:

* **FULL RUN** — the real game, 3-5 minutes per level (~20-25 min per run).
* **QUICK RUN** — rooms, enemies and rounds scaled to ~35 %, ~7 minutes in total; made for demos and the defence.

### Fairness on long levels: wings, checkpoints, buy-in

A clear level is divided into **wings** (groups of rooms) separated by locked **VIP doors**.
Clearing a wing opens the next VIP door and moves the **checkpoint**. When you die you may
**BUY IN**: pay bits (50, 90, 162 … ×1.8 each time) to respawn at the checkpoint with full health.
Otherwise the run is over (high score is saved; `R` starts a new run instantly).

## 3. The hook — LUCKY STREAK (live reels)

Every kill spins three reels in the HUD (bottom right). Symbols are the six slot symbols below.

| Reels | Effect |
|---|---|
| no match | nothing — but the reels keep your eyes glued |
| **pair** | **Warm Streak** — +25 % fire rate for 3 s |
| 🍎🍎🍎 | heal 1 apple + 1 shield charge |
| 🐴🐴🐴 | **Horseshoe Fury** — ×2 damage, pierce and ricochet, 7 s |
| 🌈🌈🌈 | **Rainboom** — rapid fire, fast hooves, free dashes, 7 s |
| 💎💎💎 | **Bit storm** — a shower of bits |
| ⭐⭐⭐ | **Cutie Mark Crisis** — every shot is a 3-bullet fan, 7 s |
| 👑👑👑 | **ALICORN MODE** — invincible, ×2.5 damage, 8 s, rainbow halo |

Crowns are wild. Combos make kills come faster, so the reels spin more often — the hook feeds the core loop.

## 4. Special levels (activities)

Each is a `LevelMode` strategy (`application/modes/`), so a new activity is one new class.

* **Pinkie's Party Room — shooting gallery.** 3 rounds of 60 s in a big party hall. Harmless **piñatas**
  bounce around; **golden piñatas** are fast and pay big. From round 2 changeling "gate-crashers" join.
  Every popped piñata drops bits *and pulls the Lucky Streak lever*. Each round is denser.
* **Roulette Pit — survival bet.** 12 spins in a round hall with three bet pads: **Red / Black / Green**.
  Before each spin stand on a pad. The ball lands on one pad: the other two **explode** (telegraphed),
  the winning pad is safe and pays bits (green pays more). Changelings keep attacking; the spin interval shrinks.
* **Discord's Vault — boss.** Discord, Spirit of Chaos (360 HP). Stage 1: chocolate-rain bombs and summons;
  stage 2: bolt rings and spirals; stage 3 (below 33 % HP): faster, more summoned mages, combined patterns.

## 5. Controls

| Input | Action |
|---|---|
| `W A S D` | Move |
| Mouse | Aim (camera leans toward the cursor) |
| Left mouse button (hold) | Fire |
| `Space` / `Shift` | **Dash** (0.18 s, brief invulnerability, rainbow trail) |
| Right mouse button / `E` | **Kick** — 120° cone, knock-back, reflects enemy bolts |
| `1`–`5` / wheel / `Q` | Weapon slots / cycle / swap to previous |
| `Tab` | Toggle the **Blueprint** (minimap + enemy arrows) |
| `B` (casino) | Second prize |
| `R` | Restart the run · `P`/`Esc` pause · `M` mute · `Enter` confirm menus |

## 6. Weapons

Data in `domain/content/weapons.ts`. Each level gives +20 % damage and +10 % fire rate.

| # | Weapon | Role |
|---|---|---|
| 1 | **Horn Bolt** | Starter, accurate, cyan magic |
| 2 | **Applebuck Scattershot** | 8 pellets, heavy knock-back, loud |
| 3 | **Sonic Rainboom SMG** | 13 shots/s, rainbow bullets |
| 4 | **Party Cannon** | Slow shell, big explosion (also loud!) |
| 5 | **Lucky Horseshoe** | Pierces everything, ricochets 4× |

Weapons 2-5 are unlocked in the casino (⭐ cards).

## 7. Enemies

| Enemy | HP | Behaviour |
|---|---|---|
| **Changeling Drone** | 1 | Rushes you around obstacles (BFS flow field) |
| **Changeling Mage** | 2 | Keeps distance, fires 3-bolt bursts; horn glows first |
| **Timberwolf** | 4 | Winds up (eyes flash), then charges in a straight line, rests |
| **Parasprite Bomber** | 1 | Sprints at you; within ~3 units it lights a 0.95 s fuse and explodes (radius 3.4). Killing it first defuses it |
| **Corrupted Royal Guard** | 6 | Shield held forward: ranged damage from the front is cut to 15 %. Kick, dash, explosions or a flank get full damage |
| **Ursa Minor** | 14 | Lumbers after you; within ~3.6 units it rears up (blast ring, 0.95 s), slams, then is winded for 1.3 s. A kill during the windup cancels the slam |
| **Changeling Sniper** | 2 | Keeps 10-19 units away, aims with a red laser, locks for the last 0.35 s and fires a fast bolt (kick reflects it) |
| **Windigo** | 3 | Fast; winds up for 0.45 s, then blinks next to you |
| **Changeling Medic** | 3 | Flees from you and heals the most wounded ally; kill it first |
| **Party Piñata / Golden Piñata** | 1 / 2 | Harmless; wander and bounce; bits + a lever pull when popped |
| **Discord** | 360 | Boss, see §4 |

All enemies have an **awareness state**: *idle* (stands guard), *patrol* (walks a route) or *alerted* (hunts you).
Sight range is 15 units; noise radii: shot 15, kick 9, explosion 20, nearby death 8 (walls halve it).

Most enemies start on a **patrol route** (chance depends on the type); when one is alerted it **shouts** and allies within 7 units with line of sight join in.

**Kill doors:** a kick at a swing door slams it open; enemies behind it take 5 x damage multiplier, are knocked back and stunned for 1.6 s, and the noise alerts the neighbourhood.

**Blueprint (passive, given on floor 1):** a minimap in the HUD and floor arrows for enemies you cannot see.

**Story:** between floors the player is at home; Postmare Parcel delivers a letter from Mr. A. Quill with the next destination ticket. An epilogue plays before the victory screen.

**Second prize:** once per casino visit, after picking a card, pay `20 + 6 x floor` bits for one more roll.

Stage 3 of Discord opens with a **chaos shift**: the pillars of the vault fly to new positions, so the cover you were using disappears.

Casino re-spin: while choosing cards you may **HOLD** up to two reels (`Q`/`W`/`E`) for +10 bits each; held reels keep their symbols and only the rest are re-rolled.

Boss mercy: each time Discord changes stage the player is healed by one apple and gets 2.4 s without attacks.

## 8. Scoring & combo

* Each kill raises the **combo**; every 3 kills the multiplier grows (×10 cap). Window: 2.6 s; getting hit breaks it.
* Level **grade S–D** from time, best combo and hits taken.

## 9. The casino (Cashier's Cage)

1. The first spin is **free**. Result → tier: *no match* common · *pair* rare · *three of a kind* epic · *👑👑👑* legendary (+150 bits).
2. Three **upgrade cards** are offered (one per reel category). Pick one — it is permanent for the run.
3. Optionally **re-spin** for bits (15, 24, 38, 61 … ×1.6) to gamble for a better tier. The current cards are lost.

| Symbol | Category | Example upgrades |
|---|---|---|
| 🍎 Apple | Vitality | Fresh Apple (heal), Hearty Hooves (+max HP), Zap Apple Jam Shield |
| 🐴 Horseshoe | Damage | Lucky Horseshoes, Piercing Gaze, Bounce House, Trixie's Trick Shot (crit) |
| 🌈 Rainbow | Speed | Rainbow Reload, Swift Hooves, Sonic Rainboom (dash cooldown) |
| 💎 Gem | Luck | Gem Magnet, Bit Mine, Combo Keeper, Instant Payout |
| ⭐ Star | Weapons | Cutie Mark Crate (new weapon), Weapon Tuning, Cutie Mark Mastery |
| 👑 Crown | Wild | counts as any symbol |

On the first visit stars are 3× more likely, so the player gets a second weapon early.

## 10. Presentation

* **Camera:** perspective, ~80° down (almost top-down), follows the player and leans toward the cursor.
* **Look (v0.2, realistic):** PBR materials (marble, parquet, carpets, felt, steel, concrete, wallpaper with wainscot) built from procedural canvas textures, ACES tone mapping, a shadow-casting key light that follows the player, warm lamp pools and wall sconces. Neon is reserved for small signs and the Lucky Streak reels. Smooth-shaded creatures (tapered legs, flowing tube manes and tails, insect wings, glossy eyes). Light bloom, vignette and film grain; chromatic aberration and colour wobble only when the combo is high.
* **Gore:** kills tear creatures apart. Heads, torsos, limbs, tails and wings fly off as bouncing, bleeding gibs with bloody stump caps; blood sprays in the air and is painted into a persistent floor-decal canvas, so the level slowly turns red like in *Hotline Miami*. Heavy hits (shotgun, cannon, bosses) burst the body into more pieces. Piñatas burst into confetti, timberwolves into wood splinters, Discord into chocolate.
* **Fonts:** Google Fonts bundled locally via `@fontsource` (Limelight for titles, Oswald for HUD text, Special Elite for typewriter text).
* **UI language ("Canterlot Deco"):** ink-black, brass, cream and crimson; flat plates with a double hairline frame, no glow or glass. Title screen is a left-aligned lock-up with a numbered menu; the floor intro is a film title card; game over is a paper receipt; upgrades are playing cards.
* **Shooting feel:** each weapon has its own recipe (flash shape, jet, smoke, casings or confetti), tracers with a hot core, directional camera kick, a reticle that kicks with every shot and shows dash cooldown, combo call-outs.
* **Audio:** 100 % synthesized with Web Audio; a four-chord synthwave loop whose intensity follows the combo.
* **No external assets** — models, textures, icons (SVG) and sound are generated by code.

## 11. Balancing cheat-sheet

| Knob | Where |
|---|---|
| Weapon numbers | `src/domain/content/weapons.ts` |
| Enemy stats | `src/domain/content/enemies.ts` |
| Level sizes, budgets, quick scale | `src/domain/content/levels.ts` |
| Upgrade values per tier | `src/domain/content/upgrades.ts` |
| Live-reel buffs | `src/domain/content/buffs.ts` |
| Symbol odds & spin price | `src/domain/rules/slotmath.ts` |
| Buy-in price | `src/domain/rules/buyIn.ts` |
| Combo window / multiplier | `src/domain/rules/scoring.ts` |
