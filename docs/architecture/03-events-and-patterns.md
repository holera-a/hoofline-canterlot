# Events and design patterns

> Part of the [Architecture](README.md).

## Events (Observer pattern)

The simulation never calls sound, particles or the HUD. It only `emit`s typed events on the `EventBus`;
anything interested subscribes. Adding a new reaction (say, a controller rumble) needs **no change** to the rules.

| Event | Typical listeners |
|---|---|
| `shot`, `impact`, `explosion` | audio, particles, screen shake |
| `enemyHit`, `enemyKilled` (carry blow direction + `heavy` flag) | audio, particles, **gore** (`Gore`, `BloodDecals`), score popups, hit-stop (`TimeScale`) |
| `enemyAlerted` | audio, red ring |
| `playerHurt`, `playerDied`, `playerRespawned` | audio, damage flash, slow-mo |
| `reelsSpun`, `streakEffect` | HUD reels, banner, audio, hue/flash |
| `wingCleared`, `doorOpened`, `checkpoint` | banner, particles, door fade |
| `roundStarted`, `rouletteSpin`, `rouletteWin`, `bossAppeared` | banner, audio |
| `levelCleared`, `phaseChanged`, `runEnded` | grade card, music, saves |
| `casinoSpin`, `cardPicked` | audio, casino UI |


## Design patterns used

| Pattern | Where |
|---|---|
| **Ports & Adapters / Dependency Inversion** | `application/ports.ts` ↔ `infrastructure/*` |
| **Dependency Injection** (manual) | `main.ts` composition root; constructors take their dependencies |
| **Observer** | `EventBus` and its listeners |
| **Strategy** | enemy AI (`application/ai/*Behavior`) and level types (`application/modes/*Mode`) |
| **State machine** | `RunSession` phases, `CasinoSession` phases, enemy phases |
| **Data-driven design** | `domain/content/*` tables: weapons, enemies, upgrades, levels, themes, buffs |
| **Object pool** | `infrastructure/three/particles.ts` (ring buffers + `InstancedMesh`) |
| **Composite / Flyweight (rendering)** | `models.ts` builds creatures from tagged parts; `Gore.ts` bakes torn-off parts into a few merged meshes per material; outline shells (`userData.outline`) are skipped by shadows and by the gore baker |
| **Decorator-like rule in the combat service** | `CombatService.damageEnemy` modifies damage by enemy AI config (`guard` shield uses `DamageOptions.ranged` and the facing vector); `BombBehavior` registers hazards with an `owner` so `killEnemy` can defuse them |
| **Template data / shared mutation** | `Level.rearrangeCover` mutates collider boxes in place and bumps `coverVersion`; the renderer reads the version and animates, the domain stays free of any view code |
| **Facade** | `LevelSimulation` hides ~8 systems behind `update()` |
| **Recursion** | BSP level generator |
