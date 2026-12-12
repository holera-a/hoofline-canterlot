# Enemies and bosses

> Part of the [Game Design Document](README.md). 

## Enemies

| Enemy | HP | Behaviour |
|---|---|---|
| **Changeling Drone** | 2 | Rushes you around obstacles (BFS flow field) |
| **Changeling Mage** | 3 | Keeps distance, fires 4-bolt bursts that lead the target; horn glows first |
| **Timberwolf** | 6 | Winds up (eyes flash), then charges in a straight line, rests |
| **Parasprite Bomber** | 1 | Sprints at you; within ~3 units it lights a 0.95 s fuse and explodes (radius 3.4). Killing it first defuses it |
| **Corrupted Royal Guard** | 9 | Shield held forward: ranged damage from the front is cut to 15 %. Kick, dash, explosions or a flank get full damage |
| **Ursa Minor** | 20 | Lumbers after you; within ~3.6 units it rears up (blast ring, 0.95 s), slams, then is winded for 1.3 s. A kill during the windup cancels the slam |
| **Changeling Sniper** | 3 | Keeps 10-19 units away, aims with a red laser, locks for the last 0.35 s and fires a fast bolt (kick reflects it) |
| **Windigo** | 5 | Fast; winds up for 0.45 s, then blinks next to you |
| **Changeling Medic** | 4 | Flees from you and heals the most wounded ally; kill it first. Sometimes drops a healing apple |
| **Party Piñata / Golden Piñata** | 1 / 2 | Harmless; wander and bounce; bits + a lever pull when popped |
| **Discord** | 460 | Boss, see [special levels](03-special-levels.md) (health x player power) |

All enemies have an **awareness state**: *idle* (stands guard), *patrol* (walks a route) or *alerted* (hunts you).
Sight range is 18 units, reaction 0.1-0.3 s; noise radii: shot 15, kick 9, explosion 20, nearby death 8 (walls halve it).

Most enemies start on a **patrol route** (chance depends on the type); when one is alerted it **shouts** and allies within 7 units with line of sight join in.

**Kill doors:** a kick at a swing door slams it open; enemies behind it take 5 x damage multiplier, are knocked back and stunned for 1.6 s, and the noise alerts the neighbourhood.

**Blueprint (passive, given on floor 1):** a minimap in the HUD and floor arrows for enemies you cannot see.

**Story:** between floors the player is at home; Postmare Parcel delivers a letter from Mr. A. Quill with the next destination ticket. An epilogue plays before the victory screen.

**Unlimited prizes:** after picking a card in the casino you can pay the spin price again and again (it rises with every spin in the visit) for another roll and another pick.

Stage 3 of Discord opens with a **chaos shift**: the pillars of the vault fly to new positions, so the cover you were using disappears.

Casino re-spin: while choosing cards you may **HOLD** up to two reels (`Q`/`W`/`E`) for +15 bits each; held reels keep their symbols and only the rest are re-rolled.

Boss mercy: each time Discord changes stage the player is healed by one apple and gets 2.4 s without attacks.

### Last words (v0.9)
When a floor boss dies, the fight freezes for a short scene: the boss's dithered, badly beaten portrait on the right, Lucky on the left, four or five lines. They are the main hint that Lucky is not the hero of this story: the jar was never stolen, she pawned it and played it away herself, and she has been chasing her own shadow through the casino.

### Healing apples (v0.8.3)
Health used to come back only from Lucky Streak and the casino. Now a fight can refill it too:
- a **medic** drops a red apple 30 % of the time, a **floor boss** always drops one;
- any other regular enemy has a 3 % chance, but only while the player is hurt;
- at most one random apple on the floor at a time, and at least 25 s between random drops (floor bosses ignore both limits);
- the apple bobs with a red halo and is **not** pulled by the coin magnet: walk over it to eat it (+1 health);
- at full health the player walks through it and it stays on the floor for later.

### Floor bosses (v0.7)

When a building floor is clear, its boss walks into the largest room of the last wing; the elevator stays shut until it falls.
Boss health is multiplied by the player's power (damage x fire rate x crit x best weapon level, ~80 % matched, capped x4; quick runs x0.4).
Every special attack is announced by name in the HUD; three stages by health, each faster.

| Boss | Floor | HP | Special attacks |
|---|---|---|---|
| **Brass Knuckles, the Pit Boss** | Lobby | 150 | Chip ring with a gap to slip through · dealer's card fans · loaded dice (land where you are AND where you are going) · bouncer charge that drops chip mines · "Security!" drones |
| **The One-Armed Bandit** | Slot Hall | 220 | Spins its own reels: cherries = aimed bursts with lead, BAR = rotating four-arm laser sweep, sevens = coin-bomb rain, jackpot (stage 3) = everything |
| **Queen Chrysalis** | Menagerie | 280 | Mirror images that shoot (find the real queen) · green fire spiral · hive dive (blinks next to you, slam ring) · changeling swarm |

### Feel (v0.7)

* **Slow motion is rare on purpose**: a cleared wing, the boss kill, a cleared level and your own death always; "cool kills" (4 kills within 0.45 s, an Ursa kill, every 20th combo kill) at most once per 8 s. Hit-stop only on heavy kills and when you are hurt, at most once per 0.6 s. Lucky Streak effects and ordinary kills never slow time. The setting "Slow motion on cool kills" turns the cool kills off.
* **Your upgrades are visible on Lucky**: golden horseshoes (damage), horn rings (pierce), a spring (ricochet), Trixie's cape (crit), a rainbow scarf (fire rate), hoof wings (speed), goggles (dash), an orbiting magnet (magnet), a coin necklace (bits), a pocket watch (combo time), orbiting shields (shield charges), apple brooches (max health), a rolled blueprint, and rings around the floating weapon (weapon level).
* **Party room economy**: piñatas drop 0-1 bits (golden 3-5); the party floor pays about twice a normal floor.
