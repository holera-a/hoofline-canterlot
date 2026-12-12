# Layers and ports

> Part of the [Architecture](README.md).

## Layers and the dependency rule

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


## Ports and adapters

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
