# Course topics → where they are in the code

A map for the examiner: each "Programming Fundamentals" topic is shown by a concrete piece of the game.

| Topic | Demonstrated by | File(s) |
|---|---|---|
| **Variables, types, operators** | strict TypeScript types everywhere (`Vec2`, `Box`, `LevelSpec`, `SpinResult`…) | `domain/**` |
| **Conditionals** | slot evaluation (pair / triple / wild crown), enemy phase logic, level phase checks | `domain/rules/slotmath.ts`, `application/ai/*` |
| **Loops** | simulation tick over entities, BFS grid, particle update | `LevelSimulation.ts`, `flowfield.ts`, `particles.ts` |
| **Functions** | small pure functions with tests: `clamp`, `lerp`, `segmentVsBox`, `spinCost`, `buyInCost`, `gradeFloor` | `domain/math/*`, `domain/rules/*` |
| **Arrays & collections** | `Map`/`Set` for hit tracking, queues for BFS, ring buffers for particle pools | `flowfield.ts`, `Projectile.ts`, `particles.ts` |
| **Recursion** | BSP split of a rectangle into rooms | `domain/world/LevelGenerator.ts` |
| **Algorithms** | BFS path-finding, ray/box intersection, shuffle, weighted choice, noise propagation | see [Architecture: algorithms](../architecture/04-algorithms.md) |
| **Randomness** | seeded PRNG so levels and luck are reproducible | `domain/math/rng.ts` |
| **Objects & classes** | `Player`, `Enemy`, `Level`, `GameWorld`, `RunSession`, `CasinoSession` | `domain/entities`, `application` |
| **Encapsulation** | derived stats are getters on `Player`; collision lives in `Level` | `Player.ts`, `Level.ts` |
| **Inheritance / interfaces** | `EnemyBehavior` interface with 5 implementations; `LevelMode` interface with 4; ports | `application/ai`, `application/modes`, `ports.ts` |
| **Polymorphism (Strategy)** | the simulation calls `behavior.update()` / `mode.update()` without knowing the concrete class | `EnemySystem.ts`, `LevelSimulation.ts` |
| **Generics & union types** | `GameEvent` discriminated union, `EventBus.on<T>` typed by event name, `Record<EnemyId, EnemyDef>` | `events.ts`, `EventBus.ts` |
| **Modules** | ES modules, layered folders, one responsibility per file | `src/**` |
| **Event-driven programming** | typed `EventBus` (Observer) | `EventBus.ts` and all listeners |
| **State machines** | run phases, casino phases, enemy AI phases | `RunSession.ts`, `CasinoSession.ts` |
| **Separation of concerns / SOLID** | clean architecture, ports & adapters, enforced by a test | `ports.ts`, `tests/architecture.test.ts` |
| **Error-free code & testing** | 58 automated tests, including headless bot playthroughs | `tests/**` |
| **I/O & persistence** | `localStorage` behind `SaveRepository` | `infrastructure/storage/*` |
| **Event loop / real time** | `requestAnimationFrame`, fixed clamp of `dt`, hit-stop and slow-motion via `TimeScale` | `main.ts`, `GameApp.ts`, `TimeScale.ts` |
| **Computer graphics** | scene graph, cameras, lights, instancing, post-processing, a custom GLSL shader | `infrastructure/three/*` |
| **Audio synthesis** | oscillators, envelopes and a step sequencer | `infrastructure/audio/WebAudioEngine.ts` |
| **Tooling** | npm, Vite, Vitest, strict `tsc`, Git history with one commit per milestone | `package.json`, `tsconfig.json` |

## Questions the examiner might ask (and where to look)

* *"Why is there no three.js in the game rules?"* — Dependency rule; `tests/architecture.test.ts` fails if it happens.
* *"How do enemies find the player around walls?"* — `FlowField`: one BFS from the player; each enemy follows the gradient.
* *"How do you guarantee every generated level is playable?"* — BSP gives a doorway for every cut; `level.test.ts` checks
  connectivity of **every** seed tried, and VIP doors are checked as openable.
* *"How can the game be tested without a browser?"* — Everything environmental is behind ports; the `Autopilot` bot
  plays complete runs in `tests/simulation.test.ts`.
* *"What is the hook?"* — Lucky Streak: a slot machine that spins on every kill ([Design: Lucky Streak](../design/02-lucky-streak.md)).
