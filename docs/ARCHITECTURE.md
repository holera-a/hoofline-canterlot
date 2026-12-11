# Architecture

The project follows **Clean Architecture** (a.k.a. ports & adapters / hexagonal): the game *rules* do not
know that three.js, the DOM, Web Audio or `localStorage` exist.

## 1. Layers and the dependency rule

```mermaid
flowchart LR
    subgraph outer[Outer layers - replaceable details]
        INF[infrastructure<br/>three.js · WebAudio · input · localStorage]
        PRE[presentation<br/>DOM HUD · menus · casino UI]
    end
    APP[application<br/>use cases · systems · AI · level modes · ports]
    DOM[domain<br/>entities · rules · content · math · level generator]
    MAIN((main.ts<br/>composition root))

    INF --> APP
    PRE --> APP
    APP --> DOM
    INF --> DOM
    PRE --> DOM
    MAIN -.creates.-> INF
    MAIN -.creates.-> PRE
    MAIN -.creates.-> APP
```

| Layer | Contains | May import |
|---|---|---|
| `src/domain` | Pure data and rules: `Player`, `Enemy`, `Level`, slot maths, scoring, weapon/enemy/upgrade tables, BSP `LevelGenerator`, geometry, BFS `FlowField`, seeded RNG | itself only |
| `src/application` | The *use cases*: `RunSession` (state machine), `LevelSimulation`, systems, AI strategies, level modes, `Autopilot`, `GameApp` frame loop, and the **ports** (`ports.ts`) | domain, application |
| `src/infrastructure` | **Adapters**: `ThreeScene`, `WebAudioEngine`, `BrowserInput`, `LocalStorageSaveRepository` | domain, application |
| `src/presentation` | DOM UI: `Hud`, `Screens`, `CasinoView`, CSS | domain, application |
| `src/main.ts` | Composition root: builds the concrete adapters and injects them | everything |

**The rule is enforced by a test** (`tests/architecture.test.ts`): it scans every import, fails the build if
a layer imports something it must not, and checks that `three` is imported only inside `infrastructure/`.
Infrastructure and presentation also never import each other.

## 2. Ports and adapters

The application layer declares the interfaces it needs in `application/ports.ts` (Dependency Inversion):

| Port | Purpose | Adapter |
|---|---|---|
| `InputPort` | one `InputState` per frame (keys, mouse) | `infrastructure/input/BrowserInput` |
| `ScenePort` | `pointerToWorld`, `worldToScreen` (needs the camera) | `infrastructure/three/ThreeScene` |
| `FrameView` | "draw yourself for this frame" | `ThreeScene` (3D) and `presentation/Ui` (DOM) |
| `AudioPort` | `unlock`, `setMusic`, `play(cue)` | `infrastructure/audio/WebAudioEngine` |
| `SaveRepository` | `load` / `save` high score & settings | `infrastructure/storage/LocalStorageSaveRepository` |

Because of this, the **whole game can be played without a browser**: the tests create a `RunSession` with an
in-memory save repository and let the `Autopilot` bot clear levels, use the casino, buy in and kill the boss.

## 3. Run-time flow

```mermaid
flowchart TD
    RAF[requestAnimationFrame] --> APPF[GameApp.frame]
    APPF --> POLL[InputPort.poll]
    POLL --> INTENT[build PlayerIntent<br/>human input or Autopilot]
    INTENT --> TS[TimeScale: hit-stop / slow-mo]
    TS --> RS[RunSession.update]
    RS --> LS[LevelSimulation.update]
    LS --> SYS[PlayerSystem → AlertSystem → EnemySystem → LevelMode<br/>→ HazardSystem → ProjectileSystem → PickupSystem]
    SYS -- emits events --> BUS[(EventBus)]
    BUS --> AUD[WebAudioEngine]
    BUS --> FX[Effects: particles · shake · flash]
    BUS --> HUD[Hud: popups · reels · banners]
    APPF --> VIEWS[FrameView.update<br/>ThreeScene + Ui]
```

### Run state machine (`RunSession`)

```mermaid
stateDiagram-v2
    [*] --> menu: attract-mode bot plays
    menu --> level: FULL / QUICK RUN
    level --> casino: elevator reached
    casino --> level: pick card, take elevator
    level --> gameOver: died
    gameOver --> level: BUY IN (checkpoint)
    gameOver --> level: new run (R)
    level --> victory: Discord defeated
    victory --> casino: endless mode
    gameOver --> menu
    victory --> menu
```

Inside a level, `GameWorld.phase` is `intro → fighting → cleared → exited` (or `dead`).

## 4. Events (Observer pattern)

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

## 5. Design patterns used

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

## 6. Algorithms (good for the oral defence)

| Algorithm | File | Used for |
|---|---|---|
| **Binary space partitioning** (recursive) | `domain/world/LevelGenerator.ts` | Random buildings: split a rectangle into rooms, add a doorway for every cut so all rooms are connected; subtrees become *wings* behind VIP doors |
| **BFS flow field** (8-neighbour, no corner cutting) | `domain/math/flowfield.ts` | One BFS from the player gives every enemy its next step around walls — O(cells) per frame instead of one path search per enemy |
| **Slab-method segment/AABB intersection** | `domain/math/geometry.ts` | Bullets vs walls, line of sight for enemies and for hiding enemies the player cannot see |
| **Swept projectile collision** | `application/systems/ProjectileSystem.ts` | Fast bolts never tunnel through thin walls |
| **Circle vs box push-out** | `domain/math/geometry.ts` | Movement collision for everything |
| **Seeded PRNG (mulberry32)** | `domain/math/rng.ts` | Reproducible levels and slot luck (`?seed=`) and deterministic tests |
| **Weighted random choice, Fisher-Yates shuffle** | `rng.ts`, `slotmath.ts` | Reel symbols, upgrade cards |
| **Noise propagation** | `application/systems/AlertSystem.ts` | A shot alerts enemies within 15 units, a kick 9, an explosion 20, a nearby death 8 (walls halve the radius) |

## 7. Testing strategy

| Test file | Checks |
|---|---|
| `geometry.test.ts`, `flowfield.test.ts` | the maths |
| `slot.test.ts` | slot evaluation, upgrade cards, buy-in price, combo, player rules |
| `level.test.ts` | every generated level is connected, deterministic per seed, VIP doors, halls, quick vs full size |
| `simulation.test.ts` | a **bot plays whole runs headless**: clear a level, casino flow, re-spin, buy-in, gallery, roulette, boss, wings & checkpoints |
| `architecture.test.ts` | the dependency rule |

Infrastructure and presentation are verified by running the build in a real browser (Playwright screenshots,
zero console errors) rather than by unit tests.

## Rendering layer notes (v0.2)

* `domain/content/floors.ts` only names materials (`FloorKind`, `WallKind`, lamp colour, darkness); `infrastructure/three/textures.ts` turns those names into procedural canvas textures. The domain never learns what a texture is.
* `LevelView` builds floors, merged walls, furniture, doors and instanced light pools from `Level` + theme.
* `Effects` is the only subscriber that turns events into particles, blood decals and `Gore.dismember(...)` calls.
* Shadows: one `DirectionalLight` (2048 map) that follows the player; materials are `MeshStandardMaterial` with ACES tone mapping.

## Notes for v0.6

* **New AI strategies**: `SnipeBehavior`, `BlinkBehavior`, `MedicBehavior`, registered in `EnemySystem` by `def.ai.kind`. `Enemy.stun` pauses the AI (used by door slams).
* **Door slam**: `PlayerSystem.slamDoor()` (called from `kick()`) is pure simulation and emits `doorSlam`; `LevelView` animates the swing-door leaves, `Effects`/audio react to the event.
* **Themes as data**: `FloorTheme.furniture` (`wall | open | post` sets) and `rug` flag select props; `LevelView` maps prop kinds to meshes.
* **Story**: `domain/content/story.ts` (data) -> `RunSession` phase `story` -> `presentation/StoryView.ts`. `storyEnabled` defaults to false so headless tests skip it.
* **Blueprint**: `Player.hasBlueprint` (domain), `presentation/Minimap.ts` and floor arrows in `EntityViews` (infrastructure) both read the same `Level`; nothing flows back.

## Notes for v0.6.1 (cartoon look)

Purely infrastructure: `toon.ts` (banded diffuse lighting), `OutlinePass` in `post.ts` (depth-based ink lines), and retuned lighting/textures. The domain and application layers are unchanged.

## Notes for v0.7

* **Music**: `infrastructure/audio/MusicEngine.ts` (sequencer + synth voices, distorted buses, side-chain) and `tracks.ts` (songs as data). `AudioPort.setMusic` takes a `MusicState { track, intensity, alicorn, danger }`; `GameApp` picks the track from the phase and the floor theme.
* **i18n**: `domain/i18n` holds the dictionaries as plain data (`en.ts` collects English from the content tables, `uk.ts` translates every key) and the pure template formatter with Ukrainian plural forms. `application/Locale` implements the `Translator` port; the language is saved in `SaveData.lang`, the browser language is read only in `main.ts`. Application code hands `Msg` keys (objectives, banners, upgrade texts) to the presentation, which renders them through `presentation/texts.ts`. `tests/i18n.test.ts` keeps both dictionaries in sync.
* **Casino**: `CasinoView` animates reel strips, particles (`CoinShower`, 2D canvas) and cards; `CasinoSession` emits `casinoReelStopped` / `casinoResult` for the sounds. `evaluateSpin` returns positional categories, `matched` and `wildAs` so card n visibly comes from reel n.
* **Elevator**: `RunSession` emits `elevatorEntered` and waits `ELEVATOR_CLOSE_TIME` before switching phase; `presentation/ElevatorTransition` animates the doors.
* **Floor bosses**: `LevelSpec.boss`; `ClearMode` spawns it when the building is clear; `application/ai/MiniBossBehavior` (strategy `miniboss`) holds the attack rotations; `domain/rules/bossScaling` scales boss health with the player's power. The HUD names attacks from the `bossAttack` event.
* **Game feel**: `TimeScale` decides on "cool kill" slow motion and emits `slowMotion`; the HUD vignette, audio whoosh and music dip listen to it. `infrastructure/three/outfit.ts` dresses the player model from `Player.mods`.
