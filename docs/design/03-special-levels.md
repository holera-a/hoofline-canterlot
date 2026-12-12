# Special levels (activities)

> Part of the [Game Design Document](README.md). 

## Special levels (activities)

Each is a `LevelMode` strategy (`application/modes/`), so a new activity is one new class.

* **Pinkie's Party Room — shooting gallery.** 3 rounds of 60 s in a big party hall. Harmless **piñatas**
  bounce around; **golden piñatas** are fast and pay big. From round 2 changeling "gate-crashers" join.
  Every popped piñata drops bits *and pulls the Lucky Streak lever*. Each round is denser.
* **Roulette Pit — survival bet.** 12 spins in a round hall with three bet pads: **Red / Black / Green**.
  Before each spin stand on a pad. The ball lands on one pad: the other two **explode** (telegraphed),
  the winning pad is safe and pays bits (green pays more). Changelings keep attacking; the spin interval shrinks.
* **Discord's Vault — boss.** Discord, Spirit of Chaos (360 HP). Stage 1: chocolate-rain bombs and summons;
  stage 2: bolt rings and spirals; stage 3 (below 33 % HP): faster, more summoned mages, combined patterns.
