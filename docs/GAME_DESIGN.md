# Game Design Document — *Hoofline Canterlot*

> **One-line pitch:** *Hotline Miami* meets a Vegas casino, set in the *My Little Pony* universe.
> Clear neon-soaked casino floors in fast, one-more-try top-down combat, then gamble your hard-earned
> **bits** on a slot machine that decides which upgrades you get.

## 1. Design pillars

| Pillar | What it means in practice |
|---|---|
| **Fast & lethal** | Small arenas, instant restart, 3 hit points, a dash and a kick. Standing still is death. |
| **Juicy** | Bloom, chromatic aberration, screen shake, hit-stop, slow-motion finishers, particles, a synth soundtrack that reacts to your combo. |
| **Risk = reward** | Bits are both your score currency and the "bet" for re-spinning the slot machine. Greed has a price. |
| **Readable chaos** | Enemies telegraph attacks (flash + sound) before they hurt you. You die because of a mistake, not because of the game. |
| **Pony-flavoured lore** | Every enemy, weapon and upgrade is a wink at the show (see [LORE.md](LORE.md)). |

## 2. Core loop

```
 ┌──────────────┐   clear all waves   ┌────────────────┐   pick 1 of 3    ┌──────────────┐
 │  FLOOR FIGHT │ ──────────────────► │  CASINO (SLOT) │ ───────────────► │  NEXT FLOOR  │
 │  (2-6 waves) │                     │  spin / re-spin │   upgrades       │  harder      │
 └──────┬───────┘                     └────────────────┘                  └──────┬───────┘
        │ die                                                                      │
        ▼                                                                          │
   GAME OVER ── press R to retry (instant) ◄──────────────────────────────────────┘
```

A **run** is one attempt. Everything (weapons, upgrades, bits) resets on death — only the
high score and best floor are saved (browser `localStorage`).

## 3. Controls

| Input | Action |
|---|---|
| `W A S D` | Move |
| Mouse | Aim |
| Left mouse button (hold) | Fire current weapon |
| `Space` / `Shift` | **Dash** (short invulnerability, leaves a rainbow trail) |
| Right mouse button / `E` | **Buck** — melee kick: big damage + knock-back, reflects enemy bolts |
| `1`–`5` / mouse wheel / `Q` | Switch weapon (`Q` = swap to previously used weapon) |
| `R` | Restart the run |
| `P` / `Esc` | Pause |
| `M` | Mute / unmute |

## 4. Player

* **Health:** 3 apples (hearts). After a hit: 1 s of invulnerability, combo is broken.
* **Dash:** 7 units in ~0.18 s, 0.25 s invulnerable, 1.2 s cooldown.
* **Buck (kick):** 0.7 s cooldown, 120° cone, damage 3, reflects hostile bolts.
* **Shield charges** (from upgrades) absorb a hit before health is lost and refill every floor.
* Everything else is a **modifier** (`player.mods`): damage, fire rate, move speed, crit chance,
  pierce, ricochet, magnet radius, bits multiplier, combo timer, dash cooldown…

## 5. Weapons

Weapons are data (see `src/data/weapons.js`). Each has a level (starts at 1); every level gives
+20 % damage and +10 % fire rate. Unlock them through the slot machine (`Cutie Mark Crate`).

| # | Weapon | Role | Notes |
|---|---|---|---|
| 1 | **Horn Bolt** | Starter, all-round | Reliable, accurate, cyan magic. |
| 2 | **Applebuck Scattershot** | Close-range burst | 8 pellets, strong knock-back, heavy recoil. |
| 3 | **Sonic Rainboom SMG** | Sustained DPS | 13 shots/s, rainbow bullets, spreads wide. |
| 4 | **Party Cannon** | Crowd control | Slow shell, big explosion, confetti shrapnel. |
| 5 | **Lucky Horseshoe** | Skill weapon | Pierces everything, ricochets off walls 4×. |

## 6. Enemies

| Enemy | HP | Behaviour | Telegraph |
|---|---|---|---|
| **Changeling Drone** | 1 | Rushes you, buzzing wings. Finds a path around obstacles (BFS flow field). | none — they are fodder, they come in swarms |
| **Changeling Mage** | 2 | Keeps distance, fires 3-bolt bursts of green magic. | horn glows before firing |
| **Timberwolf** | 4 | Winds up, then charges in a straight line; rests afterwards. | eyes flash + growl, then a charge line |
| **Discord** *(boss, planned)* | — | Chaos croupier: rearranges the room, rains bombs. | see ROADMAP |

Waves per floor: `min(2 + floor/2 + 1, 6)`. Wave budget: `5 + 3·floor + 3·waveIndex` points,
spent on enemies by cost (drone 1, mage 2, wolf 3). New enemy types unlock on later floors/waves.

## 7. Scoring & combo

* Each kill raises the **combo**; every 3 kills the multiplier goes up (cap ×10).
* The combo timer is 2.6 s (+ upgrades); being hit breaks it.
* Floor grade **S/A/B/C/D** is computed from time, best combo and damage taken (`gradeFloor`).
* **Bits** (the in-universe currency) drop from enemies. They are the "casino chips" for re-spins.

## 8. The casino (slot machine)

After every floor the player rides the golden elevator to the **Cashier's Cage**.

1. First spin is **free**. Three reels stop on symbols.
2. The result decides the **tier** of upgrades offered:

| Result | Tier | Cards offered |
|---|---|---|
| 3 different symbols | **Common** (1) | one card per reel category |
| a pair | **Rare** (2) | pair category ×2 + the odd one out |
| three of a kind | **Epic** (3) | 3 cards from that category |
| 👑 wild crowns count as any symbol | | |
| 👑👑👑 | **Legendary** (4) | 3 epic cards from different categories **+150 bits** |

3. The player may **spin again** for bits (15, 24, 38, 61 … grows ×1.6 every spin) — gambling for a better tier.
   The old cards are discarded! (That is the whole tension.)
4. Pick **one** card, take the elevator, repeat.

| Symbol | Category | Example upgrades |
|---|---|---|
| 🍎 Apple | Vitality | heal, +max health, shield charges |
| 🐴 Horseshoe | Damage | +damage, pierce, ricochet, crit |
| 🌈 Rainbow | Speed | fire rate, move speed, dash cooldown |
| 💎 Gem | Luck | bit magnet, +bits, combo timer, instant payout |
| ⭐ Star | Weapons | unlock weapon, tune current, mastery |
| 👑 Crown | **Wild** (Alicorn) | counts as any symbol |

On the **first** visit star symbols are 3× more likely so the player gets a second weapon early.

## 9. Presentation

* **Camera:** perspective camera looking down at ~65°, smoothly following the player and leaning toward the cursor.
* **Look:** dark purple casino, emissive neon edges, glowing bullets, low-poly "voxel" ponies.
* **Post-processing:** bloom, chromatic aberration, scan-lines, vignette, subtle colour wobble when the combo is high.
* **Audio:** 100 % synthesized with the Web Audio API (no audio files): weapon sounds, coin jingles,
  slot ticks and a four-chord synthwave loop whose intensity follows the combo.
* **No external art assets** — every model, texture, icon and sound is generated by code.
  That keeps the repository tiny and the licensing simple.

## 10. Balancing cheat-sheet

| Knob | Where |
|---|---|
| Weapon numbers | `src/data/weapons.js` |
| Enemy stats & wave budget | `src/data/enemies.js` |
| Upgrade values per tier | `src/data/upgrades.js` |
| Symbol odds & spin price | `src/logic/slotmath.js` |
| Combo window / multiplier | `src/logic/scoring.js` |
