# Testing strategy

> Part of the [Architecture](README.md).

## Testing strategy

| Test file | Checks |
|---|---|
| `geometry.test.ts`, `flowfield.test.ts` | the maths |
| `slot.test.ts` | slot evaluation, upgrade cards, buy-in price, combo, player rules |
| `level.test.ts` | every generated level is connected, deterministic per seed, VIP doors, halls, quick vs full size |
| `simulation.test.ts` | a **bot plays whole runs headless**: clear a level, casino flow, re-spin, buy-in, gallery, roulette, boss, wings & checkpoints |
| `architecture.test.ts` | the dependency rule |

Infrastructure and presentation are verified by running the build in a real browser (Playwright screenshots,
zero console errors) rather than by unit tests.
