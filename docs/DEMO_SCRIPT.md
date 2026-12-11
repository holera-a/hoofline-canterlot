# Demo script (≈ 3 minutes)

Open the game with **`?demo&seed=5`** so the luck is repeatable and the cheat keys work
(`http://localhost:5173/?demo&seed=5`, or the built `dist/` served statically).

| Time | Do | Say |
|---|---|---|
| 0:00 | Title screen — the bot plays behind the logo | "It is *Hotline Miami* in a casino with ponies. The background is an autopilot bot — the same code that tests the game." |
| 0:15 | Click **QUICK RUN** | "A full run is 5 levels of 3-5 minutes; quick run is the same game, smaller buildings." |
| 0:25 | Walk out of the entrance room, fire at a door | "Enemies guard rooms. They notice me by sight — or by *noise*. That shot woke the next room." |
| 0:50 | Kill a few, watch the bottom-right reels | "**This is the hook: every kill pulls the lever.** A pair gives a buff, three of a kind a power-up, three crowns make me an Alicorn." |
| 1:10 | Press `F2` (all weapons), switch with `1`-`5`, kick an enemy with `RMB` | "Five weapons, dash, kick; the kick reflects enemy bolts." |
| 1:30 | Clear the first wing (or `F3`) | "Clearing a wing opens the VIP door and saves a checkpoint. If I die I can **buy in** with my bits." |
| 1:50 | Walk into the golden elevator → Cashier's Cage | "Second slot machine: free first spin, three upgrade cards, and I can gamble bits for a better tier." |
| 2:15 | Spin (`Space`), pick a card (`1`-`3`), `Enter` | "Upgrades are permanent for the run." |
| 2:30 | Reload with **`?demo&level=3`** or **`level=5`** → activity / boss | "Special levels are plugins: the shooting gallery, the roulette pit, and the Discord boss." |
| 2:50 | Show the repo: `docs/ARCHITECTURE.md` diagram, run `npm test` | "Clean architecture: the rules know nothing about three.js; a test enforces it; 58 tests, including a bot that plays whole levels." |

## Tips

* `F1` god mode makes the demo risk-free; `F4` gives bits for casino re-spins.
* If the venue computer is slow, resize the window smaller — the game scales with resolution.
* `M` mutes the music if the room is noisy.
