# The casino (Cashier's Cage)

> Part of the [Game Design Document](README.md). 

## The casino (Cashier's Cage)

1. The first spin is **free**. Result → tier: *no match* common · *pair* rare · *three of a kind* epic · *👑👑👑* legendary (+75 bits).
2. Three **upgrade cards** are offered (one per reel category). Pick one — it is permanent for the run.
3. Optionally **re-spin** to gamble for a better tier. The current cards are lost.
4. **Spin as long as you can pay.** After picking a card you may buy *another prize* (`B`): a new spin and a new pick, and everything you took stays yours. There is no limit except your wallet.

**Prices (rising):** the first spin is free; every later spin, re-spin or extra prize in the same visit costs `(20 + 8 × floor) × 1.3^(paid spins already bought)` bits (28, 36, 47, 61, 79 … on floor 1). The price resets on the next visit. Holding a reel adds 15 bits per held reel.

**Money is scarce on purpose:** coins dropped by enemies, bosses, roulette and the Lucky Streak storm are halved (`ECONOMY_SCALE = 0.5` in `domain/rules/economy.ts`, with random rounding so single-bit drops still happen), *Instant Payout* gives 20 / 45 / 100 bits, and a buy-in after death starts at 35 bits. A typical floor pays 30-60 bits, i.e. about 3-5 spins, so "all-in at the cage" competes with saving for a buy-in.

| Symbol | Category | Example upgrades |
|---|---|---|
| 🍎 Apple | Vitality | Fresh Apple (heal), Hearty Hooves (+max HP), Zap Apple Jam Shield |
| 🐴 Horseshoe | Damage | Lucky Horseshoes, Piercing Gaze, Bounce House, Trixie's Trick Shot (crit) |
| 🌈 Rainbow | Speed | Rainbow Reload, Swift Hooves, Sonic Rainboom (dash cooldown) |
| 💎 Gem | Luck | Gem Magnet, Bit Mine, Combo Keeper, Instant Payout |
| ⭐ Star | Weapons | Cutie Mark Crate (new weapon), Weapon Tuning, Cutie Mark Mastery |
| 👑 Crown | Wild | counts as any symbol |

On the first visit stars are 3× more likely, so the player gets a second weapon early.
