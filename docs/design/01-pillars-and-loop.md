# Pillars and core loop

> Part of the [Game Design Document](README.md). 

## Design pillars

| Pillar | What it means in practice |
|---|---|
| **Fast & lethal** | Top-down, 3 apples of health, a dash and a kick. Standing still is death; restart is one key. |
| **Hotline Miami structure** | You clear *buildings* room by room. Enemies guard rooms, patrol and are **alerted by sight or noise** — every gunshot wakes the neighbours. You only see enemies you have line of sight to. |
| **Juicy** | Bloom, chromatic aberration, screen shake, hit-stop, slow-motion finishers, particles, a synth soundtrack that follows your combo. |
| **Risk = reward** | Bits are score *and* the stake for casino re-spins and the **buy-in** that revives you. Greed has a price. |
| **A hook that shows itself** | The Lucky Streak reels (see [Lucky Streak](02-lucky-streak.md)) are visible, understandable in seconds and different every time — ideal for a demo. |
| **Pony lore** | Every enemy, weapon and upgrade is a wink at the show ([lore](lore.md)). |


## Core loop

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
| 3 | *Random per run:* **Pinkie's Party Room** *or* **Roulette Pit** | Activity | see [special levels](03-special-levels.md) | ~3-4 min |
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
